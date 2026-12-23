# Badabing Wings Zone — Website Setup Guide

What's in this folder:

| File | What it does |
|---|---|
| `index.html` | The new public website |
| `content.json` | All the text, prices, photos and hours. The site reads this file, and the admin portal edits it |
| `admin.html` | The admin portal (yoursite.com/admin.html) |
| `images/` | Photos you upload through the admin portal end up here |
| `square-checkout-worker.js` | A small server that sends customers to Square's payment page |
| `CNAME`, `.nojekyll` | Settings files GitHub Pages needs for your domain |

There are four parts: **(1) put the site on GitHub, (2) point the domain at it, (3) set up the admin login, (4) turn on Square payments.**

> ⚠️ **Before you start:** badabingwingszone.com currently runs on Toast. When you point the domain at GitHub (Part 2), the Toast ordering page at that address stops working. Do Parts 1, 3 and 4 first, test the new site at its temporary `github.io` address, and switch the domain last.

---

## Part 1 — Put the site on GitHub

1. Create a free account at **github.com** if you don't have one.
2. Click **+ → New repository**. Name it, for example, `badabing-website`. Set it to **Public** (GitHub Pages is free for public repositories). Click **Create repository**.
3. On the new repository page, click **uploading an existing file**. Drag in **everything in this folder**, including the `images` folder, `CNAME` and `.nojekyll`. Click **Commit changes**.
   - On a Mac, files starting with a dot are hidden. Press `Cmd + Shift + .` in Finder to show them.
   - You can leave `square-checkout-worker.js` and `SETUP-GUIDE.md` out of the repository. They're harmless if you upload them.
4. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then branch **main** and folder **/ (root)**. Click **Save**.
5. After a minute or two, the site is live at `https://YOUR-USERNAME.github.io/badabing-website/`. Open it and check it.

## Part 2 — Point badabingwingszone.com at GitHub

1. Find out where the domain is registered, for example GoDaddy, Namecheap, Squarespace/Google Domains, or Toast itself. If you aren't sure, look the domain up at **lookup.icann.org**. The "Registrar" line names the company.
   - If Toast registered the domain for you, ask Toast support to transfer it to you, or to give you DNS access.
2. In the registrar's **DNS settings**, delete the old A and CNAME records for `@` and `www` that point to Toast. Then add these records:

   | Type | Host / Name | Value |
   |---|---|---|
   | A | @ | 185.199.108.153 |
   | A | @ | 185.199.109.153 |
   | A | @ | 185.199.110.153 |
   | A | @ | 185.199.111.153 |
   | CNAME | www | YOUR-USERNAME.github.io |

3. Back in GitHub, go to **Settings → Pages → Custom domain**. Enter `badabingwingszone.com` and click **Save**. (The `CNAME` file already contains it.)
4. DNS changes can take from a few minutes to 24 hours to spread. When GitHub shows a green check, tick **Enforce HTTPS**.
5. Optional but recommended: in GitHub, open your profile picture menu, go to **Settings → Pages**, and **verify** the domain. That stops anyone else from claiming it on GitHub.

## Part 3 — Admin portal login

The admin portal saves changes straight to your GitHub repository. GitHub rebuilds the site, and changes go live in about a minute. Logging in uses a GitHub **access token**, a password that works only for this one repository.

1. On GitHub, open your profile picture menu and go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Fill it in like this:
   - **Name:** `Badabing admin`
   - **Expiration:** 1 year (put a calendar reminder to renew it)
   - **Repository access:** *Only select repositories* → pick `badabing-website`
   - **Permissions → Repository permissions → Contents:** **Read and write**
3. Click **Generate token**, copy it, and keep it somewhere safe, such as a password manager. GitHub shows it only once.
4. Go to `https://badabingwingszone.com/admin.html` and enter your GitHub username, the repository name (`badabing-website`), branch `main`, and the token. Tick **Remember me** only on a computer you trust.

With the admin portal you can:
- **Menu:** edit names, prices and descriptions, upload photos, mark items **Out of stock**, choose which items appear in **Fan Favorites**, add or remove sizes (for example 6/12/18… wings), and add, reorder or delete items and categories.
- **Homepage:** edit the hero slideshow, promo blocks, the "Hungry yet?" banner and the About section.
- **Location & Hours:** update your address, phone number and opening hours. ⚠️ The closing times are placeholders ("From 11:30 AM") because your current site doesn't list them. Fill these in first.
- **Ordering & Payments:** pause online ordering, require scheduled orders, set the delivery fee and tax rate, add a sauce flavor list, and paste in the Square checkout address.
- **Brand & Social:** set the logo, announcement bar and social links.

After editing, click **Save & publish**. Use **Download backup** now and then to keep a copy.

> 📸 **Photos:** the starter photos are still loaded from Toast's servers. They stop loading if you cancel Toast, and in that case the site shows branded placeholder tiles instead. Re-upload your own photos through the admin portal (**Upload photo**) so they're stored in your own repository.

## Part 4 — Square payments

Every order placed on the website is paid on **Square's own secure checkout page**. Card details never touch your website. The website needs a small "checkout worker" that holds your Square secret key and creates the checkout. It runs free on Cloudflare.

### 4a. Get your Square keys
1. Go to **developer.squareup.com** and sign in with your Square account. Then go to **Apps → + (Create app)**, for example "Badabing Website".
2. Open the app. At the top, switch to **Sandbox** (test mode) first.
   - **Credentials:** copy the **Sandbox Access token**.
   - **Locations:** copy the **Location ID**.
3. Later, when you go live, switch to **Production** and copy the **Production Access token** and your real restaurant's **Location ID**.

### 4b. Create the checkout worker (Cloudflare, free)
1. Sign up at **dash.cloudflare.com**. Then go to **Workers & Pages → Create → Create Worker**. Name it `badabing-checkout` and click **Deploy**.
2. Click **Edit code**, delete everything in the editor, paste in the whole contents of `square-checkout-worker.js`, and click **Deploy**.
3. Go to the worker's **Settings → Variables and Secrets** and add:

   | Name | Type | Value |
   |---|---|---|
   | `SQUARE_ACCESS_TOKEN` | **Secret** | your Square access token |
   | `SQUARE_LOCATION_ID` | Text | your Location ID |
   | `SQUARE_ENV` | Text | `sandbox` (change to `production` when live) |
   | `SITE_URL` | Text | `https://badabingwingszone.com` (while testing, use `https://YOUR-USERNAME.github.io/badabing-website`) |

4. Copy the worker's address, for example `https://badabing-checkout.yourname.workers.dev`.
5. In the admin portal, go to **Ordering & Payments → Checkout service URL**, paste the address, and click **Save & publish**.

### 4c. Test, then go live
1. With `SQUARE_ENV = sandbox`, place an order on the site. You'll land on a Square test checkout. Pay with Square's test card **4111 1111 1111 1111**, any future expiry date, any CVV, and ZIP 94103.
2. Check that the test order appears in the **Square Sandbox dashboard** with the right items, sizes, notes and pickup time.
3. When everything looks right, change `SQUARE_ACCESS_TOKEN` to the **Production** token, `SQUARE_LOCATION_ID` to the real location, and `SQUARE_ENV` to `production`.

**How it works and why it's safe:**
- The worker re-checks every price against your live menu, so nobody can change a price in their browser.
- Out-of-stock items can't be ordered.
- Pickup orders come into Square with the customer's name, phone number and scheduled pickup time.
- For delivery orders, Square's checkout asks for the address, and the delivery time is written on the ticket.
- Sales tax is added at the rate you set in the admin portal. **Confirm your exact rate** (11.75% is the starting value) with your accountant.
- After paying, customers return to your site and see a "Thanks, your order is in" message.

---

### Quick troubleshooting
- **The admin portal says the token was refused:** the token expired or doesn't have *Contents: Read and write* on this repository. Make a new one.
- **A change saved but the site looks the same:** wait about a minute, then hard-refresh (`Ctrl/Cmd + Shift + R`).
- **The checkout button says payment is still being set up:** the Checkout service URL is empty in the admin portal.
- **"Square couldn't start checkout":** in Cloudflare, open the worker and go to **Logs**. The Square error is shown there. It's usually a wrong token, the wrong Location ID, or sandbox and production keys mixed up.
