# Rules #
- The server entry point is server.js in the repository root.
- Static files (HTML, CSS, JavaScript, images) are in the public folder.
- The front end uses plain HTML, CSS and JavaScript. No frameworks.
- The server uses Node.js with Express.
- Keys and passwords are read from environment variables and are never
written in the code.
- The .env file and the node_modules folder are never committed.
- Each task ends with a commit and a push.
- Never use git reset or force push.
- The database connection string is read from process.env.DATABASE_URL.
- All SQL queries are parameterized.
- Passwords are hashed with bcrypt. Sessions are stored in the database, not in server memory.
  
# Web application Description

**Application name and a one-sentence description :** thelistsweleave

  Lists are like poems – constantly reflecting the human desire to accomplish, obtain, or understand something. This application seeks to anonymously collect the pieces of our lives that we jot down in our notes apps, sticky notes,and scrap pages, and create a sort of database of the human experience. 

**Group members:** Individual 

**Intended users, and what they use currently:** Anyone who currently uses google keep, notes apps, or sticky notes to jot down their lists. 

This application is intended for any person with access to a computer or a phone, and who wants to submit a piece of themselves. Especially those people whose lives are organized through a collection of lists. 

**Application Description**
Pages: "Home page" with web app title and link to "Archive" page, and clickable notepad; "CONTRIBUTE" which opens when notepad is clicked and houses customizable notes styles, fonts, colors, and a text input feature; "Explore" which houses notes submitted by users.

**Design:** Scrapbook style using provided images in media folder, home page background color (#FFFFFF) with black text and box outlines. Heading, section and placeholder text font (Dotcom font). 

**Interactive features:**
Clicking on notepad: Opens "Scribble" Page 
Contribute Page: Contains a notepad and pencil. Next to the notepad the page hosts a "Choose style" and "Choose color" button. When "choose style" is clicked, users click through 5 notepad styles (sticky note, notepad, crumpled page, notebook page, paper napkin). When "choose color" is clicked, users cycle through 3 writing utensils (pencil, pen, and marker). Pencil corresponds to black text, pen corresponds to blue text, and marker corresponds to red text). Pencil uses Patrick Hand Google font. Pen uses Atkinson Hyperlegible google font. Marker uses Permanent Marker google font. 

The notepad has an editable section "title", and below an editable section "Leave your list here". 

The "Explore" page piles submitted notes with their selected styles and lets visitors switch to a staggered grid. Newer notes layer above older notes in the pile; selecting a note opens a readable dialog that can be closed to choose another.

Submitted notes are stored in the web application database. Selected note style and color are kept. 

**User Flow:**
  Step 1: Choose note style and text color by clicking the buttons
  Step 3: Type in your list (users can choose to add a title, or leave that section blank)
  Step 4: Submit to the database
  Step 5: Explore the database

**Notes on Text** 
  Text box should fit the shape of the note image 
  Text size should shrink to fit within the box 
  150 word limit per note, insert word counter into the text boxes
  
**Server routes:**
When "Choose style" is selected, the user prompts the server to push out one of the 5 stored styles out to the user. When "choose color" is selected, the server pushes out the writing utensil style. The utensil style, color, and font are linked together. 
  
**Minimum version:**
Deployed Vercel web application on a public URL with an interactive interface built on HTMP, CSS, and JavaScript alongside a server. 

**Additional features, in priority order:**
  UTF-8 encoding to store different alphabets in text boxes
  
Main technical risk and fallback plan: An issue that could happen with this website is the potential attraction of spam or harmful content due to the open submission form of the website. Should store an encrypted backup in a separate location in case the website goes down in order to not lose data. 
