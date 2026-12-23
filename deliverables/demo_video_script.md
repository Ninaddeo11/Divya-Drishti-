# Two-minute demo: narration and capture plan

Everything shown here runs from this repository. Real footage and simulated parts are labelled on screen.

## Before recording
- Start the app locally, or use the deployed site with Vercel Deployment Protection turned off. Use Chrome at 1440 × 900, turn off notifications, and close other tabs.
- Rehearse the whole run once just before recording. Place search and routing are cached after the first run, so the take is smooth.
- Then clear the saved route (DevTools → Application → Local Storage → delete `dd-route`) so the planner shows on camera.
- Have your own 10-second dashcam clip ready for the opening. Caption it with the place and "real footage".
- Speak at an even pace: about 280 words in total.

## 0–10 s · Real footage
Play your 10-second dashcam clip with the caption "Real footage · [place]".

Say: "A ghat road in Maharashtra. One speed sign covers the whole climb, but every bend needs a different speed, and in rain or at night you see the bend too late."

## 10–30 s · Plan any route
Cut to the app. Click **Authority**. In **From** type "Wai" and pick Wai, Satara; in **To** type "Mahabaleshwar". Leave the limit at 80 km/h and click **Plan route**.

Say: "Divya Drishti works on any route in India. It takes the real road shape from OpenStreetMap, cuts it into 100-metre pieces and gives every bend its own safe speed. Wai to Mahabaleshwar: 36 kilometres, 360 segments, scored in about a second."

## 30–50 s · Road authority view
Point at the risk map and the ranked list. Click the top-ranked bend (R-0008: radius 17 m, wet 20 km/h). Switch **Weather** from Wet night to Dry day, then back.

Say: "Red is high risk. This bend has a 17-metre radius: 26 kilometres per hour when dry, 20 when wet, on a road signed for 80. Change the weather and every speed updates. The road team gets a ranked list with suggested checks such as chevrons, signs and sight distance."

## 50–80 s · Driver guidance
Click **Driver**, scroll to route guidance and click **Simulate drive** (Time ×4). Wait until the panel shows **Ease off · Left severe bend in 103 m**.

Say: "For the driver, the same numbers become a warning. Before each bend it gives the direction, the distance and the advisory speed, and the simulated car slows itself to show what the assist would do. On a real phone it uses GPS and the gyroscope. It only advises: it never controls the vehicle."

Hold **SOS** for 1.5 seconds, show the countdown sheet, then click **I'm OK, cancel**.

Say: "One press-and-hold opens SOS: a countdown to 112 and your location to a saved contact."

## 80–95 s · Camera
Click **Camera**, then **Play dashcam demo**. Let the boxes and the "Attention · car in centre view" alert appear.

Say: "The phone camera runs object detection on the device. No video is uploaded. It tracks vehicles and people and warns when something closes in fast."

## 95–120 s · Honest limits and next step
Click **Reports** and show the CSV, GeoJSON and PDF cards. End on the risk map.

Say: "Everything exports for GIS tools and site visits. What we have not proven: radius comes from map data, banking, friction and limits are assumed, the camera is untested at night and in rain, and there is no field trial yet. Our next step is one 50 to 100 kilometre ghat road with a district road team: compare our ranked bends with a survey, then a supervised trial. Divya Drishti: a safe speed for every bend."

## Numbers used, checked on 23 December 2026
- Wai → Mahabaleshwar: 35.9 km, 360 segments, 3 hairpins.
- Tightest bend near Wai: radius 17 m; car advisory 26 km/h dry, 20 km/h wet; 80 km/h limit assumed.
- Route guidance at Time ×4: "Ease off · Left severe bend in 103 m · R 17 m · advisory 20 km/h".

If OpenStreetMap or OSRM changes the route, re-read these numbers in the app and adjust the narration before recording.
