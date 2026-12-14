# PDF permissions

In **PDF security**, open **Current PDF permissions** to see the effective
printing, copying, annotation, form, page assembly, editing and accessibility
flags reported by the document security handler. Choose **Protection settings**
to set flags for a new AES-256 copy. The security workspace seeds the controls
from the existing flags after authentication. Editing those flags requires the
current owner credential, followed by the new opening and owner credentials.

The three printing levels are disallowed, low resolution and full resolution.
New AES-256 encryption enables accessibility extraction. Individual flags for
annotations, forms, page order and other changes correspond to revision 6
permissions. Older handlers may combine several of these permissions.
PDF readers apply flags according to their own policies. Evaluate sharing and
confidentiality using authentication and distribution controls.

**Remove encryption** removes the permission dictionary from the saved copy.
Metadata edits on authenticated documents retain their existing permission
bits and encryption method. **Allow opening without a password** keeps PDF
restrictions through the owner password and lets recipients open the file
without entering an opening password.
