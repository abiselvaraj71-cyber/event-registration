const path = require("node:path");
const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");

const app = express();
const port = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "gather";

if (!mongoUri) {
  throw new Error("MONGODB_URI is required. Set it in your environment or .env file.");
}

const client = new MongoClient(mongoUri);
const publicDirectory = __dirname;
const database = () => client.db(databaseName);

app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

app.get("/", (request, response) => {
  response.sendFile(path.join(publicDirectory, "index.html"));
});

app.get("/style.css", (request, response) => {
  response.sendFile(path.join(publicDirectory, "style.css"));
});

app.get("/script.js", (request, response) => {
  response.sendFile(path.join(publicDirectory, "script.js"));
});

app.get("/api/events", async (request, response, next) => {
  try {
    const events = await client
      .db(databaseName)
      .collection("events")
      .find({ date: { $gte: new Date() } })
      .sort({ date: 1 })
      .toArray();

    response.json(events.map((event) => ({
      id: event._id.toString(),
      title: event.title,
      description: event.description,
      date: event.date,
      location: event.location,
    })));
  } catch (error) {
    next(error);
  }
});

app.post("/api/registrations", async (request, response, next) => {
  const { eventId, name, email } = request.body || {};
  const normalizedName = typeof name === "string" ? name.trim() : "";
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (
    normalizedName.length < 1 ||
    normalizedName.length > 100 ||
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    typeof eventId !== "string" ||
    !ObjectId.isValid(eventId)
  ) {
    return response.status(400).json({ error: "Enter a valid name, email, and event." });
  }

  try {
    const selectedEvent = await database().collection("events").findOne({
      _id: new ObjectId(eventId),
      date: { $gte: new Date() },
    });

    if (!selectedEvent) {
      return response.status(404).json({ error: "That event is no longer available." });
    }

    await database().collection("registrations").insertOne({
      eventId: selectedEvent._id,
      name: normalizedName,
      email: normalizedEmail,
      createdAt: new Date(),
    });

    response.status(201).json({ message: "Registration saved." });
  } catch (error) {
    if (error.code === 11000) {
      return response.status(409).json({ error: "This email is already registered for that event." });
    }
    next(error);
  }
});

app.use((error, request, response, next) => {
  console.error("Request failed:", error);
  if (response.headersSent) {
    return next(error);
  }
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500;
  response.status(status).json({
    error: status < 500 ? "The request body is invalid or too large." : "The server could not complete your request.",
  });
});

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function seedEventsIfEmpty() {
  const events = database().collection("events");
  if (await events.countDocuments() > 0) {
    return;
  }

  await events.insertMany([
    {
      title: "Coffee & Conversation",
      description: "Meet new people over a relaxed morning coffee and good conversation.",
      date: daysFromNow(7),
      location: "The Greenhouse Cafe",
    },
    {
      title: "Creative Sunday Workshop",
      description: "Spend an afternoon making something by hand in a friendly studio.",
      date: daysFromNow(14),
      location: "Northside Art Studio",
    },
    {
      title: "Evening in the Garden",
      description: "Enjoy an easygoing evening outdoors with music and local food.",
      date: daysFromNow(21),
      location: "Riverside Community Garden",
    },
  ]);
}

async function start() {
  await client.connect();
  await database().collection("registrations").createIndex(
    { eventId: 1, email: 1 },
    { unique: true },
  );
  await seedEventsIfEmpty();

  app.listen(port, () => {
    console.log(`Event registration app is running at http://localhost:${port}`);
  });
}

start().catch(async (error) => {
  console.error("Could not start the app:", error);
  await client.close();
  process.exitCode = 1;
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await client.close();
    process.exit(0);
  });
}
