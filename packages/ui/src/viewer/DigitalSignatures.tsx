import type { ManagementState } from '@pdf/viewer';
import type { SignatureCopy } from './decoration-context';
import { ToolDisclosure } from './ToolDisclosure';

export function DigitalSignatures({
  state,
  text,
}: {
  state: ManagementState;
  text: SignatureCopy;
}) {
  if (state.phase === 'idle' || state.phase === 'checking') return null;
  const report = state.signatures;
  const signatures = report?.signatures ?? [];
  const date = (value: number) =>
    Number.isFinite(value) ? new Date(value).toLocaleString() : '—';
  return (
    <ToolDisclosure
      className="signature-verification"
      label={
        signatures.length
          ? `${text.digital} · ${signatures.length}`
          : text.digital
      }
    >
      <p>
        {
          text[
            report?.status ??
              (state.error === 'encrypted' ? 'encrypted' : 'unknown')
          ]
        }
      </p>
      {signatures.length > 0 && (
        <>
          <ol>
            {signatures.map((signature, index) => (
              <li key={index}>
                <p>
                  {text[signature.integrity]}
                  {signature.format && (
                    <>
                      {' '}
                      · <bdi>{signature.format}</bdi>
                    </>
                  )}
                </p>
                <dl>
                  {signature.signedBytes !== undefined && (
                    <>
                      <dt>{text.covered}</dt>
                      <dd>{signature.signedBytes.toLocaleString()}</dd>
                    </>
                  )}
                  {!!signature.laterBytes && (
                    <>
                      <dt>{text.later}</dt>
                      <dd>{signature.laterBytes.toLocaleString()}</dd>
                    </>
                  )}
                  {signature.certification && (
                    <>
                      <dt>{text.permission}</dt>
                      <dd>{signature.certification}</dd>
                    </>
                  )}
                  {signature.certificate && (
                    <>
                      {signature.certificate.commonName && (
                        <>
                          <dt>{text.certificate}</dt>
                          <dd>
                            <bdi>{signature.certificate.commonName}</bdi>
                          </dd>
                        </>
                      )}
                      <dt>{text.validFrom}</dt>
                      <dd>{date(signature.certificate.notBefore)}</dd>
                      <dt>{text.validUntil}</dt>
                      <dd>{date(signature.certificate.notAfter)}</dd>
                    </>
                  )}
                  {signature.claimedTime !== undefined && (
                    <>
                      <dt>{text.claimed}</dt>
                      <dd>{date(signature.claimedTime)}</dd>
                    </>
                  )}
                </dl>
                {signature.fieldLocked && <p>{text.locked}</p>}
              </li>
            ))}
          </ol>
          <p>{text.trust}</p>
        </>
      )}
    </ToolDisclosure>
  );
}
