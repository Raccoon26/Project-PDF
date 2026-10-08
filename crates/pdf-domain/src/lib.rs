//! Local-only contracts. No HTTP client, Tauri, filesystem implementation or PDF engine.
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JobError {
    Cancelled,
    ResourceLimit,
}

#[derive(Debug, Clone, Copy)]
pub struct ResourceBudget {
    pub max_memory_bytes: u64,
    pub max_concurrency: usize,
    pub max_queued_jobs: usize,
}
impl ResourceBudget {
    pub fn validate(self) -> Result<Self, JobError> {
        if self.max_memory_bytes == 0 || self.max_concurrency == 0 || self.max_queued_jobs == 0 {
            Err(JobError::ResourceLimit)
        } else {
            Ok(self)
        }
    }
}
#[derive(Clone, Default)]
pub struct CancellationToken(Arc<AtomicBool>);
impl CancellationToken {
    pub fn cancel(&self) {
        self.0.store(true, Ordering::Release);
    }
    pub fn check(&self) -> Result<(), JobError> {
        if self.0.load(Ordering::Acquire) {
            Err(JobError::Cancelled)
        } else {
            Ok(())
        }
    }
}
/// Future adapters fill a caller-owned bounded buffer; never return an entire document.
pub trait LocalDocumentSource {
    type Error;
    fn size_bytes(&self) -> u64;
    fn read_range(
        &mut self,
        offset: u64,
        output: &mut [u8],
        cancel: &CancellationToken,
    ) -> Result<usize, Self::Error>;
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_unbounded_budgets() {
        for budget in [
            ResourceBudget {
                max_memory_bytes: 0,
                max_concurrency: 1,
                max_queued_jobs: 1,
            },
            ResourceBudget {
                max_memory_bytes: 1,
                max_concurrency: 0,
                max_queued_jobs: 1,
            },
            ResourceBudget {
                max_memory_bytes: 1,
                max_concurrency: 1,
                max_queued_jobs: 0,
            },
        ] {
            assert!(matches!(budget.validate(), Err(JobError::ResourceLimit)));
        }
    }
    #[test]
    fn cancellation_reaches_worker_clones() {
        let token = CancellationToken::default();
        let worker = token.clone();
        assert_eq!(worker.check(), Ok(()));
        token.cancel();
        assert_eq!(
            std::thread::spawn(move || worker.check()).join().unwrap(),
            Err(JobError::Cancelled)
        );
    }
    #[test]
    fn accepts_finite_budget() {
        assert!(ResourceBudget {
            max_memory_bytes: 1024,
            max_concurrency: 2,
            max_queued_jobs: 4
        }
        .validate()
        .is_ok());
    }
}
