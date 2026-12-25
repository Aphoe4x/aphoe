# aphoe

My portfolio. Plain HTML, CSS and JavaScript, with self-hosted fonts and no runtime build step.

**Live:** <https://aphoe4x.github.io/aphoe/>

## What is here

The site is split into a few clear areas:

- `index.html` is the home page: hero, selected work, more things I have built, selected contributions, off the clock folders, writing, about story, contact and the Job Radar feature card.
- `work/` has the full project index with filters and a case study for every project.
- `writing/` has short notes on engineering and the things I am learning.
- `about/` has my story, stack, experience, education and quick facts.
- `404.html` is the not found page.
- `assets/` holds the stylesheet, JavaScript, fonts, icons, covers and the certificate PDF.

All internal links are relative and point at explicit `index.html` files, so the site works from the GitHub Pages project path `/aphoe/`.

## Featured work

- **Whot**: a multiplayer Nigerian card game with one shared rules engine, realtime rooms and an AI table. <https://naija-whot.start.ng/>
- **shop-website**: a React, Express and Supabase storefront with Google sign-in, cart and checkout. <https://shop-website-dun.vercel.app>
- **Book with Aphoe**: a Laravel 12 booking marketplace with server-side pricing and database-level slot protection. <https://book-with-aphoe.onrender.com>
- **Learncraft**: a Laravel 12 course platform with video lessons and server-graded quizzes. It is a demonstration build only and still needs proper hosting for real users. <https://github.com/Aphoe4x/Learncraft>
- **Todo List**: tasks, calendar, kanban board and a Pomodoro timer in plain HTML, CSS and JavaScript. <https://todo-list-afolabi.netlify.app>
- **Job Radar**: a Laravel app that filters eight free public job feeds into a ranked shortlist for Nigeria-based applicants. <https://job-radar-ivory-one.vercel.app/jobs>
- **Inside the Engine**: a browser visualizer that runs a real from-scratch SQL engine one page read at a time. <https://aphoe4x.github.io/inside-the-engine/>
- **Contributed to Ziki**: I contributed to parts of Ziki during HNG15. Ziki is built and owned by its team, and I do not claim it as my product. <https://ziki.dev>
- **Contributed to Zedu**: I contributed to parts of Zedu during HNG15, including AI features, the web app, the mobile app, the desktop app and the backend API. Zedu is built and owned by its team, and I do not claim it as my product. <https://zedu.chat>

## HNG AI Cohort Finalist Certificate

HNG AI Cohort Finalist Certificate (2026). A+ grade, Top 70 out of 13,000 registered interns. Issued by HNG Internship on 15 November 2026.

![HNG AI Cohort Finalist Certificate awarded to Afolabi Abdulbasit O.](assets/img/hng-certificate.png)

[Open the certificate PDF](assets/img/hng-certificate.pdf)

## Run it locally

There is no build step. Serve the folder with any static server:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000/>. To preview the exact project path, serve the parent folder and open <http://localhost:8000/aphoe/>.

## Built with

- Semantic HTML, one hand-written stylesheet and a small vanilla JavaScript file.
- Self-hosted Geist and Caveat fonts in `assets/fonts/`.
- A 3D standby monitor inline in the hero headline that swaps clock faces and widgets, drags between pages and lifts open on click.
- Light theme by default with a persisted dark toggle, subtle click sounds with a sound toggle, a live Lagos clock, scroll reveals, draggable rails, work filters, folder dialogs, TOC highlighting and reading progress.
- A sticky footer with an interactive canvas pile of thank you stickers: drag a sticker, tap and type on a phone or type on a keyboard to drop a word, or press Enter to shake the pile.
- No frameworks, no trackers and no external requests at runtime.

## Contact

- Email: <aphoe4x@gmail.com>
- GitHub: <https://github.com/Aphoe4x>
- LinkedIn: <https://www.linkedin.com/in/abdulbasit-afolabi-604784275/>
- X: <https://x.com/aphoe_x>
