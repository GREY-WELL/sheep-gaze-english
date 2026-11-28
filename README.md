# Sheep — English Edition

Static head tracking, eye tracking, spotlight and blink interaction. All camera processing runs in the visitor's browser.

## Free GitHub Pages deployment

Use a public repository on GitHub Free. In Settings > Pages choose Deploy from a branch, main, /docs. No custom domain, billing setup, Actions workflow, Git LFS or paid server is required.

The project URL is https://OWNER.github.io/REPOSITORY/. Keep the account and repository names unchanged to retain the URL. Commit subsequent changes to the same repository and branch. Git history supports reverting changes. Hosting remains subject to GitHub's service terms, availability and free-tier limits.

## Maintenance

The published files are in docs/. Open index.html, head.html, eyes.html or combined.html through an HTTP(S) server. Do not open via file://. Model files, scripts, images and audio are bundled locally. .nojekyll preserves static asset names.

Visual settings, uploaded backgrounds and mask corrections are browser-local, not synchronized between visitors. The mask editor can save and export corrections, but rebuilding processed masks remains an offline authoring step. GitHub Pages cannot execute the original Python preprocessing pipeline or local Node POST /api/corrections endpoint.

Camera and sound require visitor permission/user gestures. Fullscreen and performance depend on browser/device support. Do not claim camera validation without an actual camera session on the deployed origin.
