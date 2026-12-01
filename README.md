# PESU PYQ Downloader

A Chrome extension that finds, downloads and merges **PES University library question papers (PYQs)** into a single PDF.

The usual way means searching [library.pes.edu](http://library.pes.edu/Search.aspx) and downloading papers one by one. With this extension you type the subject, pick how many years back to go, and get one combined PDF.

## Features
- Searches the library's **Digital Library** and goes through every results page
- Filters: **last N years**, **batch** (e.g. UE21 and newer), **course code** (e.g. `ME351`), question papers only, title starts with the subject
- A ticked list you can edit before downloading
- Merges everything into **one PDF**, newest first, with a title page before each paper
- Option to also save each paper separately

## Install
1. Download this repo (**Code → Download ZIP**) and extract it, or `git clone` it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the folder that contains `manifest.json`.

Works in Chrome, Edge and Brave.

## Use
1. Open http://library.pes.edu/Search.aspx and **sign in** with your library Member Id and password.
2. In the **PYQ Downloader** panel on the right:
   - Type the subject name (e.g. *Heat Transfer*)
   - Choose **Last N years** and **Batch from**
   - Optionally add a course code
3. Click **1. Find papers** and untick anything you don't want.
4. Click **2. Download & merge** to get `Subject_PYQs_YYYY-YYYY.pdf`.

## How it works
- `content.js` runs on the library search page and submits the ASP.NET search form with your session, including the paging postbacks.
- When you're signed in, each result links straight to its PDF (`digital/qp/….pdf`), which the extension fetches.
- PDFs are merged in the browser with [pdf-lib](https://pdf-lib.js.org/). No server is involved, and your credentials are never read or stored.

## Privacy
PESU PYQ Downloader collects no personal data. It doesn't read, store or send your library password. It has no analytics and no external servers, and it talks only to `library.pes.edu`. Downloaded papers are merged locally in your browser and saved to your computer.

## Notes
- This is for personal study use by PESU students with library access. Please don't hammer the library server; the extension waits briefly between downloads.
- If a download fails, a **Save debug info** button appears. Open an issue with that file.

Made by Tejas Gouda.
