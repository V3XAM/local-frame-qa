# Testing the release candidate
Run `node --test test/*.test.cjs`. Build with `node build.cjs`.
The tests operate on generated RGBA arrays and inspect the reproducible generated distribution; they do not simulate browser behavior.
Before releasing:
- Download the standalone HTML and open it locally in Chrome on a phone/tablet, then repeat in airplane mode.
- Run the synthetic demo: aligned = OK, shifted = REVIEW, missing = FAIL; inspect the rows and both downloadable reports.
- Select original and candidate images under the same basename; check their dimensions and count.
- Test a missing file, same basename twice on one side, image with false extension, a damaged file, and duplicates under different names. Check that the user can identify the issue.
- Cancel during a batch; verify the JSON partial flag; rerun and verify the new report.
- Use only original or appropriately licensed images, never confidential reference data when reporting an issue.
- Do not interpret automatic edge agreement as a proof of object masks/collision geometry.
