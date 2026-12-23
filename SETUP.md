# Putting Skate Scout online

This gets the app live at a free address like `https://yourname.github.io/rink-report/`. You need a free GitHub account and about 15 minutes. No coding.

## 1. Create a GitHub account

Go to github.com and sign up. Pick a username you're happy to have in the app's web address.

## 2. Create an empty repository

1. Click the **+** at the top right, then **New repository**.
2. Name it `rink-report`.
3. Choose **Public**. Free GitHub Pages sites need a public repository.
4. Leave every "Add" box unticked (no README, no .gitignore, no licence).
5. Click **Create repository**.

## 3. Get the code into it

**Easiest: let Claude do it.** Tell Claude your GitHub username. Claude asks for access to the `rink-report` repository, and you approve it once. Claude then uploads everything.

**By hand:** on the empty repository page, click **uploading an existing file**. Drag in everything from the unzipped `rink-report` folder and click **Commit changes**.

On a Mac, Finder hides folders whose names start with a dot, so the `.github` folder won't drag across. Add that one file separately:

1. Click **Add file > Create new file**.
2. Type the name `.github/workflows/deploy.yml`. The slashes create the folders.
3. Paste in the contents of `deploy.yml` from the zip and click **Commit changes**.

## 4. Turn on GitHub Pages

1. In the repository, open **Settings > Pages**.
2. Under **Build and deployment > Source**, choose **GitHub Actions**.

## 5. Publish

1. Open the **Actions** tab.
2. Click **Refresh schedules and publish**, then **Run workflow**.
3. After about two minutes the run shows a green tick, and its summary shows the site's address.

The schedules then refresh by themselves every morning and afternoon.

## 6. Put it on your phone

- **iPhone:** open the address in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the **⋮** menu, then **Add to home screen** or **Install app**.

## If something goes wrong

- **A red X in Actions:** click the run to see which step failed, and paste the message to Claude.
- **Schedules stop updating after a couple of months:** GitHub pauses scheduled jobs in repositories with no recent changes. Open **Actions**, select the workflow and click **Enable workflow**.
