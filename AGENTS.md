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
  
# Website Proposal

**Application name and a one-sentence description :** thelistsweleave

  Lists are like poems – constantly reflecting the human desire to accomplish, obtain, or understand something. This application seeks to anonymously collect the pieces of our lives that we jot down in our notes apps, sticky notes,and scrap pages, and create a sort of database of the human experience. 

**Group members:** Individual 

**Intended users, and what they use currently:** Anyone, google keep, notes apps, sticky notes

  This application is intended for any person with access to a computer or a phone, and who wants to submit a piece of themselves. Especially those people whose lives are organized through a collection of lists. 

**User Flow:**
  Step 1: Choose list style (prompt or no prompt)
  Step 2: Choose note style and color 
  Step 3: Type in your list (users can choose to add a title, or leave that section blank)
  Step 4: Submit to the database
  Step 5: Explore the database
  
**Server routes:**
  When “prompt” option is chosen, the server sends a request to a built in database of prompts, and pushes one out to the user 
  
**Minimum version:**
  Deployed Vercel web application on a public URL with an interactive interface built on HTMP, CSS, and JavaScript alongside a server. 

**Additional features, in priority order:**
  User profile to store their lists 
  UTF-8 encoding to store different alphabets in text boxes

**Advanced features: Database**
  
Main technical risk and fallback plan: An issue that could happen with this website is the potential attraction of spam or harmful content due to the open submission form of the website. Should store an encrypted backup in a separate location in case the website goes down in order to not lose data. 
