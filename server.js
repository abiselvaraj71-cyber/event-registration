const path = require("node:path");
const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");

const app = express();
const port = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "gather";
const publicDirectory = path.join(__dirname, "public");

let client = null;
let initPromise = null;

function createHttpError(message, status) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function seedEventsIfEmpty(db) {
  const events = db.collection("events");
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

async function getDatabase() {
  if (!mongoUri) {
    throw createHttpError(
      "MONGODB_URI is not configured. Add it in your .env file or Vercel Environment Variables.",
      500,
    );
  }

  if (!initPromise) {
    const nextClient = new MongoClient(mongoUri);
    client = nextClient;
    initPromise = (async () => {
      await nextClient.connect();
      const db = nextClient.db(databaseName);
      await db.collection("registrations").createIndex(
        { eventId: 1, email: 1 },
        { unique: true },
      );
      await seedEventsIfEmpty(db);
      return db;
    })().catch(async (error) => {
      initPromise = null;
      if (client === nextClient) {
        client = null;
      }
      await nextClient.close().catch(() => {});
      throw error;
    });
  }

  return initPromise;
}

app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
app.use(express.static(publicDirectory));

app.get("/api/events", async (request, response, next) => {
  try {
    const db = await getDatabase();
    const events = await db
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
    const db = await getDatabase();
    const selectedEvent = await db.collection("events").findOne({
      _id: new ObjectId(eventId),
      date: { $gte: new Date() },
    });

    if (!selectedEvent) {
      return response.status(404).json({ error: "That event is no longer available." });
    }

    await db.collection("registrations").insertOne({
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
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 500;
  let message = "The server could not complete your request.";
  if (error.expose && error.message) {
    message = error.message;
  } else if (status < 500) {
    message = "The request body is invalid or too large.";
  }
  response.status(status).json({ error: message });
});

async function start() {
  await getDatabase();
  app.listen(port, () => {
    console.log(`Event registration app is running at http://localhost:${port}`);
  });
}

if (require.main === module) {
  start().catch(async (error) => {
    console.error("Could not start the app:", error);
    if (client) {
      await client.close().catch(() => {});
    }
    process.exitCode = 1;
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, async () => {
      if (client) {
        await client.close().catch(() => {});
      }
      process.exit(0);
    });
  }
}

module.exports = app;
