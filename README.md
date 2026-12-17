# Silent Voice

Move your lips without making a sound, and your device says the words.

You teach it your own phrases by mouthing each one five times. It works in any language, because it learns your mouth and not a dictionary. Everything runs in the browser: video is never sent or saved.

**Try it:** [silent-voice-wine.vercel.app](https://silent-voice-wine.vercel.app). Open it on your phone, allow the camera and teach it a phrase.

**Status: early experiment.** It has been tested on simulated mouths, a drawn face and one real person, not yet on a range of people. Don't rely on it in an emergency or as anyone's only way to communicate.

## Run it

```sh
npm install      # downloads the face tracker and font
npm run build    # copies them into site/vendor
npm start        # serves ./site, then open the address it prints
npm test         # engine tests
npm run bench    # accuracy on simulated mouths
```

Cameras only work over `https` or on `localhost`. The repo has a `vercel.json`, so importing it into Vercel just works. To use it on a phone, host the `site` folder on any static host. After the first visit it also opens offline, and you can add it to your home screen.

## How it works

1. [MediaPipe Face Mesh](https://www.npmjs.com/package/@mediapipe/face_mesh) finds 468 points on the face.
2. `features.js` turns them into 12 numbers about the mouth, measured relative to the head, so leaning or tilting doesn't look like talking.
3. `segmenter.js` finds where a phrase starts and stops.
4. `model.js` decides what it was. A small neural network, trained on your takes inside your browser, tells phrases apart. Dynamic time warping checks the result is close to something you actually taught it. If the two aren't sure, it asks you instead of guessing.

## Use the engine in your own project

```js
import { mouthFeatures, Segmenter, train, recognise } from 'silent-voice';

const model = train([{ id: 'water', takes }, { id: 'hello', takes: others }]);
const segmenter = new Segmenter();

// for every camera frame
const { values, forward } = mouthFeatures(landmarks, video.videoWidth, video.videoHeight);
const event = segmenter.push(performance.now(), values, forward);
if (event?.type === 'phrase') console.log(recognise(model, event.frames));
```

The package isn't on npm yet, so import it from `site/engine/index.js` for now.

## What it can't do

- **Free speech.** It only knows phrases you taught it.
- **Words that look the same.** "Pat" and "bat" are identical on the lips. Longer phrases work better.
- **Other people.** Each person needs to teach it their own mouth.
- **Tongue and teeth.** It only sees lip and jaw shape.

On simulated mouths with 12 phrases and medium camera noise, it spoke the right phrase 245 times out of 300, asked 55 times and never spoke a wrong one. It wrongly spoke on 13 of 200 phrases it hadn't been taught. Real faces will be harder.

## Using it

1. Tap **Add a phrase**, type what it should say and mouth it five times, closing your mouth after each one.
2. Mouth it again and your phone says it.
3. If it says "Not sure yet", tap the right phrase. It saves that as another take and gets surer.
4. Each phrase can use the phone's voice or a recording of a real voice, which helps for languages the phone can't speak.

## Help wanted

Reports from real use matter most: which phrases get mixed up, on what phone, in what light. Feedback from people who have lost their voice, and from speech and language therapists, is especially welcome.

## Licence

MIT. Includes MediaPipe Face Mesh (Apache 2.0, Google) and Rethink Sans (SIL Open Font Licence).
