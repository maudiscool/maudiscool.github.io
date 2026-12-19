# Maud Preseun — Aerial Photography & Film

My drone portfolio website. It's plain HTML, CSS and JavaScript with no build step and no frameworks, so it runs on any web host, including GitHub Pages.

```
index.html        home page: hero, highlights, about, contact
work.html         full portfolio with filters
css/style.css     all styling
js/main.js        gallery, filters and full-screen viewer
js/works.js       list of photos and films (generated, don't edit by hand)
media/            web-ready photos (full resolution) and 4K film clips
media.txt         THE list to edit: what's on the site, titles, places, order
highlights.txt    which pieces appear as highlights on the home page
tools/            scripts that make media/ from the original drone files
```

## Publishing on GitHub Pages

1. In VS Code, open this `portfolio-site` folder, open **Source Control** (Ctrl+Shift+G), and click **Publish to GitHub**. Choose a **public** repository.
   - Name the repository `<your-username>.github.io` and the site will be at **https://<your-username>.github.io**.
   - Any other name, such as `portfolio`, gives **https://<your-username>.github.io/portfolio/**.
2. On GitHub, open the repository and go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After a minute or two, the site address appears at the top of that page.

**Your own domain** (e.g. `maudpreseun.com`): buy it from any registrar, enter it under **Settings → Pages → Custom domain**, and follow GitHub's DNS instructions. Turn on **Enforce HTTPS** once that's done.

**Size:** GitHub Pages allows sites up to 1 GB. This site is well under that, but at 4K the films are the heavy part. If you add many more, check the size with `du -sh media`.

## Adding or changing work

1. Put the original photo or video in the **Drone beelden** folder (one level up from this one).
2. Add a line to `media.txt`. The order there is the order on the site.
3. Build the media in Terminal:
   ```sh
   cd ~/"Documents/Drone beelden/portfolio-site"
   python3 tools/build.py
   ```
   This makes:
   - photos: a full-resolution copy with the GPS location removed, plus a lighter grid version
   - films: an 8-second 4K clip, a small preview loop and a poster frame

   Films use the middle 8 seconds unless you put a start time (in seconds) in the 7th field. To re-cut a clip, delete its three files in `media/films/` and run the build again.
4. Commit and push (Source Control → Commit → Sync). The live site updates within a minute or two.

To change the highlights on the home page, edit `highlights.txt` (one id per line, e.g. `lucky-bay`) and run the build again.

To change the text, the email address or the about section, edit `index.html`. To change the hero film, set `HERO_SOURCE` in `tools/build.py`, delete `media/hero*`, and rebuild.

## Portfolio groups

The Portfolio page shows the work in groups (Mountains & canyons, Sea & coast, ...).
Which photo or film is in which group, and in what order, is set in `categories.txt`.
New work that isn't in any group yet shows up under "More" until you add it there.

## Globe page

`globe.html` shows a globe with a pin for each place. The places come from
`media.txt`, and their positions are in `places.txt` (place | latitude | longitude).
If you add work from a new place, add a line for it to `places.txt` and run
`python3 tools/build.py` again. The globe code and earth pictures are in `vendor/`.

## Contact form

The form on the home page sends messages to your email through formsubmit.co
(free, no account). The very first message triggers an email from FormSubmit
asking you to confirm. Click the link in it once, and after that every message
arrives in your inbox.

## Try it locally

```sh
cd ~/"Documents/Drone beelden/portfolio-site"
python3 -m http.server 8000
```
Then open http://localhost:8000.

## Prints page

`prints.html` shows sizes and prices (A5, A4, A3) and asks people to order by email. Change prices directly in `prints.html`. The room picture is drawn in `css/prints.css`, with the frames at true scale.
