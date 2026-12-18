# Hotel Automation Agent

A Node.js starter implementation for the Azzurro Hotels "Run the hotel for a day" assessment.

## 1. Setup

```bash
npm install
cp .env.example .env
```

Open `.env` and add your API key. Do not commit `.env` or share your key.

## 2. Test safely first

Keep `DRY_RUN=true` in `.env`. Then run:

```bash
npm run check
npm start
```

The program reads status, rooms, bookings and events, prints decisions, but does not make POST requests while dry-run is enabled.

When the decisions look correct, change `DRY_RUN=false` and run the program again. The final run should only be started once, after practice.

## 3. What it does

- Polls `/status`, `/rooms`, `/bookings` and `/events?after=...`.
- Uses the event cursor and a local state file to avoid replaying handled events.
- Assigns arriving guests only to free, clean, suitable rooms.
- Respects room-size upgrades (never downgrade) and step-free guests being on floor 1.
- Starts cleaning only after checkout, when the room is unoccupied and a cleaner is not already inside.
- Limits active cleaning jobs to two and repair jobs to one.
- Replies once to each guest message and uses `escalate=true` for safety or refund requests.
- Starts a repair for a reported broken-room issue.
- Reads notices and takes an action only when the notice clearly identifies a room and action. Ambiguous notices are logged for human review.

## 4. Important assumptions to verify during the practice run

The screenshots show the endpoint names and key fields, but do not show every complete JSON response schema. Therefore the code includes defensive field normalization and logs unknown shapes. Verify the actual response fields during the practice run before setting `DRY_RUN=false`.

In particular, check the returned fields for:
- room number, floor, room type, occupied status, clean status and cleaner-inside status;
- booking ID, assigned room, booking status, step-free requirement and room comment;
- event cursor, event ID, event type and event data.

If the API uses different field names, update the small normalization helpers in `src/rules.js`.

## 5. Assessment rules reflected in this implementation

- Hotel day: 06:00–22:00.
- Room endings 1 or 2: single; 3 or 4: double; 5: family.
- Step-free guests must be on floor 1.
- A larger room is allowed; a smaller room is not.
- Checkout makes a room dirty; cleaning should happen within 4 hotel hours.
- Never clean an occupied room.
- Two cleaners; each cleaning takes 30 minutes.
- One repair person; each repair takes 45 minutes.
- Guest messages: reply within 2 hours, or 30 minutes if someone could get hurt.
- Broken-room repairs: dispatch within 2 hours.
- Only a manager can approve refunds. The program never promises a refund.

## 6. Run notes

The process stops when `/status` indicates the hotel day has finished. Keep the terminal open during the run. Do not start multiple copies of the agent against the same hotel day.
