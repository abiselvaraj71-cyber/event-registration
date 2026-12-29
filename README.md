# Gather event registration

A small event-registration app with an HTML/CSS/JavaScript frontend, a Node.js and Express API, and MongoDB storage. It does not include user accounts or payments.

## Run locally

1. Install Node.js 20.19 or newer and start a MongoDB server, or create a MongoDB Atlas database.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Copy `.env.example` to `.env` and set `MONGODB_URI` to your MongoDB connection string. `MONGODB_DB` selects the database name and defaults to `gather`.
4. Start the app:

   ```sh
   npm start
   ```

5. Open <http://localhost:3000>.

The app adds three sample events the first time it connects to an empty database. Registrations are stored in the `registrations` collection; duplicate registrations for the same event and email are rejected.
