# PDF forms

Open a PDF and select **Forms**. **Fill form** shows supported inputs on
the page. Use Tab for the next accessible visible input, or **Go to next
input** to continue across pages. In multiline
fields, Enter starts a new line. In one-line fields, Enter completes the
edit. Clicking away also commits the edit as one undo step. The field
list shows missing required values and helps locate input widgets. An
unfinished form can be saved.

Use page tools to reorder, duplicate or extract pages of a supported form.
You can edit an independent field as soon as its page is copied. The form
list shows names assigned to avoid collisions after a merge or duplication.
The save message reports when an omitted page contained a selected radio
option.

Use **Design form** to choose and place an input. Click, drag or place it
in the current page center. Select a field to edit its name, label,
geometry, default, requirements and appearance. For choice fields, put
each option on its own line. Separate an export value and different
display label with a tab. Use numeric coordinates, the resize handle or
the arrow keys for precision. Control-click or Command-click additional
widgets on a page to align them.
You can place a field on a new blank page immediately. To move a widget,
select it, navigate to another page and choose **Move this widget to the
current page**. Single-line text fields with a positive maximum length
can use one character per box.

**Form data and flattening** contains reset, local JSON import and export,
and flattening. Review the affected fields before applying a batch. JSON
is saved on the device and can contain sensitive values. Flattening
converts the visible widget appearance to vector page content and removes
it from the active form. The page action covers fields whose widgets are
all on that page. Use Save a copy and reopen the result. Field removal
and flattening do not provide redaction.

See [PDF form compatibility](PDF_FORM_COMPATIBILITY.md) and
[DEV-14 validation](DEV_14_VALIDATION.md).
