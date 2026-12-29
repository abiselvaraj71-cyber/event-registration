const eventList = document.querySelector("#event-list");
const eventsStatus = document.querySelector("#events-status");
const eventSelect = document.querySelector("#event");
const registrationForm = document.querySelector("#registration-form");
const registrationStatus = document.querySelector("#registration-status");
const submitButton = document.querySelector("#submit-button");

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function addTextElement(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderEvents(events) {
  eventList.replaceChildren();
  eventSelect.replaceChildren(new Option("Choose an event", ""));

  for (const event of events) {
    const option = new Option(event.title, event.id);
    eventSelect.add(option);

    const card = document.createElement("article");
    card.className = "event-card";
    addTextElement(card, "p", "event-date", formatDate(event.date));
    addTextElement(card, "h3", "", event.title);
    addTextElement(card, "p", "event-description", event.description);
    addTextElement(card, "p", "event-location", event.location);

    const button = document.createElement("button");
    button.className = "button";
    button.type = "button";
    button.textContent = "Save your spot";
    button.addEventListener("click", () => {
      eventSelect.value = event.id;
      document.querySelector("#register").scrollIntoView({ behavior: "smooth" });
      eventSelect.focus({ preventScroll: true });
    });
    card.append(button);
    eventList.append(card);
  }

  eventsStatus.textContent = events.length
    ? ""
    : "There are no upcoming events right now. Please check back soon.";
}

async function loadEvents() {
  eventsStatus.textContent = "Loading events…";

  try {
    const response = await fetch("/api/events");
    if (!response.ok) {
      throw new Error("Could not load events.");
    }

    const events = await response.json();
    renderEvents(events);
  } catch (error) {
    eventsStatus.textContent = "Events could not be loaded. Please try again later.";
    console.error("Loading events failed:", error);
  }
}

registrationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  registrationStatus.textContent = "";
  delete registrationStatus.dataset.kind;
  submitButton.disabled = true;
  submitButton.textContent = "Registering…";

  const formData = new FormData(registrationForm);
  const registration = {
    eventId: formData.get("eventId"),
    name: formData.get("name"),
    email: formData.get("email"),
  };

  try {
    const response = await fetch("/api/registrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(registration),
    });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Registration could not be completed.");
    }

    registrationStatus.dataset.kind = "success";
    registrationStatus.textContent = "You’re registered! We’ve saved your spot.";
    registrationForm.reset();
  } catch (error) {
    registrationStatus.dataset.kind = "error";
    registrationStatus.textContent = error.message || "Registration failed. Please try again.";
    console.error("Event registration failed:", error);
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = 'Register for event <span aria-hidden="true">→</span>';
  }
});

loadEvents();
