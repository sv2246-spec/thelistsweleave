const express = require("express");
const path = require("path");

const app = express();
const port = 3000;

app.use(express.static(path.join(__dirname, "public")));
app.use("/media", express.static(path.join(__dirname, "Media")));

app.get("/api/hello", (req, res) => {
  res.json({ message: "Hello from the server" });
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
