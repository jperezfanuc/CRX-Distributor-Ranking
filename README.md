# CRX Distributor Rankings (static site)

## Deploy to Netlify
- Fastest: log in to app.netlify.com > Add new site > Deploy manually > drag this folder (or the zip contents) onto the page.
- Or Git: push this folder to a GitHub repo > Netlify "Import from Git". No build command; publish directory is "." (already set in netlify.toml).

## Update data
- Edit data/distributors.json and redeploy, OR
- Use "Import CSV" in the header (template: data/template.csv). Imported data stays in the browser only.

## Branding
- Replace assets/logo.svg with the official logo file from your brand portal (keep the filename or update index.html).
- Brand colors are CSS variables at the top of styles.css (--yellow, --black). Confirm hex values against official brand guidelines.

## Scoring
- Each metric is min-max normalized 0-100 across distributors, multiplied by its weight / total weight.
- Attainment = unitsSold / unitsTarget, capped at 150%.
- Tiers: Platinum >= 80, Gold >= 60, Silver >= 40, else Developing (edit TIERS in app.js).
- Weight changes are saved in the viewer's browser.

## Security note
Netlify sites are public by default. Pages are tagged noindex, but use Netlify password/access protection before uploading real distributor data.
