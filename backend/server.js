const express = require("express");
const cors = require("cors");
require("dotenv").config();

const mongoose = require("mongoose");
const chatRouter = require("./routes/chat");

const app = express();

const port = process.env.PORT_NO || 3000;
const mongo_url = process.env.MONGODB_URI;
// app.use(cors());
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

app.use("/api", chatRouter);

// API calls
app.get("/", (req, res) => {
  res.json({
    success: "ok",
  });
});

// MongoDB connection
const connectDb = async () => {
  try {
    await mongoose.connect(mongo_url);

    console.log("DB connected successfully..");

    app.listen(port, () => {
      console.log(`http://localhost:${port}`);
    });
  } catch (err) {
    console.log("DB not connected! Something went wrong");
    console.log(err);
  }
};

connectDb();
