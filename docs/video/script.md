# Demo video script (target 2:50, hard limit 3:00)

Order follows the judging: what it does, who it's for, where AWS fits. Captions are burned in, so the
video works with no voice-over. Voice-over lines are optional (krishna).

| Time | Picture | Caption / voice-over |
|---|---|---|
| 0:00–0:15 | Foggy station title card → phone screen, home page | "December. Fog. Your first train is late and you have a 15-minute change at New Delhi. Run, or wait?" · "RelayTrain: know before you run." |
| 0:15–0:45 | Phone: tap Try a demo trip → dashboard (Safe, 4%) | "For fog-season commuters with two trains. One tap sets up a trip: Ghaziabad → New Delhi → Panipat." · "It shows the chance you miss your change, in plain words, and a plan B." |
| 0:45–1:00 | +5 min → risk rises | "The first train is 5 minutes late. Risk goes up, but you're still fine." |
| 1:00–1:15 | Go silent → skip ahead ×4: chip fades, "20 min ago", no alarm | "Then the updates stop. We don't pretend: uncertainty widens, but no false alarm." |
| 1:15–1:30 | Roll in fog → visibility 150 m → At risk, toast | "Fog rolls in. Trains slow down. Now it's a 65% chance you miss it." |
| 1:30–1:40 | Email arrives (inbox) with plan B | "One email, at the right moment, with plan B: the 19:15, 100% chance you make it." |
| 1:40–1:50 | Clear all → Safe + "You're safe again" | "If things recover, exactly one all-clear." |
| 1:50–2:00 | How it decides chart | "Thresholds with hysteresis, a rate limit, and a patchy-data guard: the hard part, solved." |
| 2:00–2:35 | Architecture diagram, then 5 s each: Scheduler schedules · Lambda logs · DynamoDB items · SNS topic + subscription · Amplify app · CloudWatch dashboard | "Built on AWS: EventBridge Scheduler runs the engine every 2 minutes on Lambda. DynamoDB stores trips and evaluations. SNS sends the alert. Amplify hosts the app. CloudWatch watches it all." |
| 2:35–2:50 | Closing card | "Real timetable and simulated delays today: India has no public live train API. Plug in a licensed feed and it's ready for this winter." · "RelayTrain. Know before you run." |
