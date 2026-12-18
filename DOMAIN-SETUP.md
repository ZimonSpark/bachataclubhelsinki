# Activating bachataclubhelsinki.org (Porkbun → GitHub Pages)

Setup: domain registered at **Porkbun**, site hosted free on **GitHub Pages** from the
GitHub account `ZimonSpark`, repo `bachataclubhelsinki`.

---

## Step 1: Put the site on GitHub

Run these in PowerShell from this folder (`C:\Simon's Coding\BachataClub Website`):

```powershell
git init -b main
git add .
git commit -m "First test page"
gh repo create bachataclubhelsinki --public --source . --push
```

Turn on GitHub Pages (serves the `main` branch root):

```powershell
gh api -X POST repos/ZimonSpark/bachataclubhelsinki/pages -f "source[branch]=main" -f "source[path]=/"
```

Check it works at **https://zimonspark.github.io/bachataclubhelsinki/** (can take 1–2 minutes).

---

## Step 2: Clean up Porkbun's default records

1. Log in at **porkbun.com** → **Account → Domain Management**.
2. Next to `bachataclubhelsinki.org`, click **DNS** (or *Details → DNS Records*).
3. **Delete** Porkbun's parking records. They usually look like:
   | Type  | Host | Answer              |
   |-------|------|---------------------|
   | ALIAS | *(blank)* | `pixie.porkbun.com` |
   | CNAME | `*`  | `pixie.porkbun.com` |
4. Also make sure **URL Forwarding** for the domain is **off** (Domain Management → *URL Forwarding*).

---

## Step 3: Add the GitHub Pages records

In Porkbun's DNS form, add each row below. **Host** blank = the root domain
(`bachataclubhelsinki.org`). Leave TTL at the default (600).

### A records (IPv4), 4 rows

| Type | Host | Answer |
|------|------|--------|
| A | *(leave blank)* | `185.199.108.153` |
| A | *(leave blank)* | `185.199.109.153` |
| A | *(leave blank)* | `185.199.110.153` |
| A | *(leave blank)* | `185.199.111.153` |

### AAAA records (IPv6), 4 rows

| Type | Host | Answer |
|------|------|--------|
| AAAA | *(leave blank)* | `2606:50c0:8000::153` |
| AAAA | *(leave blank)* | `2606:50c0:8001::153` |
| AAAA | *(leave blank)* | `2606:50c0:8002::153` |
| AAAA | *(leave blank)* | `2606:50c0:8003::153` |

### CNAME for www, 1 row

| Type | Host | Answer |
|------|------|--------|
| CNAME | `www` | `zimonspark.github.io` |

Copy-paste list (same values):

```
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
2606:50c0:8000::153
2606:50c0:8001::153
2606:50c0:8002::153
2606:50c0:8003::153
zimonspark.github.io
```

---

## Step 4: Connect the domain in GitHub

The `CNAME` file in this folder already tells GitHub the domain. To set it explicitly too:

```powershell
gh api -X PUT repos/ZimonSpark/bachataclubhelsinki/pages -f "cname=bachataclubhelsinki.org"
```

Or in the browser: repo → **Settings → Pages → Custom domain** → `bachataclubhelsinki.org` → **Save**.

### Optional but recommended: verify the domain (stops anyone else claiming it on GitHub)

1. GitHub → your profile picture → **Settings → Pages → Add a domain** → `bachataclubhelsinki.org`.
2. GitHub shows a TXT record. Add it in Porkbun:
   | Type | Host | Answer |
   |------|------|--------|
   | TXT | `_github-pages-challenge-ZimonSpark` | *(the code GitHub shows you)* |
3. Click **Verify** in GitHub (after a few minutes).

---

## Step 5: Wait, then turn on HTTPS

- DNS usually works within **10–30 minutes** (up to 24 h worst case).
- Check from PowerShell:

```powershell
Resolve-DnsName bachataclubhelsinki.org -Type A
```

  You should see the four `185.199.x.153` addresses.
- Once GitHub's **Settings → Pages** page shows a green "DNS check successful", tick
  **Enforce HTTPS** (the certificate can take up to an hour to appear).

Done: **https://bachataclubhelsinki.org** and **https://www.bachataclubhelsinki.org** both show the test page.

---

## Updating the site later

Edit files here, then:

```powershell
git add .
git commit -m "Update site"
git push
```

GitHub Pages redeploys automatically in about a minute.
