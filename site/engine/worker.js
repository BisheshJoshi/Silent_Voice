import { train, selfTest } from './model.js';
onmessage = ({ data: { job, phrases } }) => {
  postMessage({ job, model: train(phrases) });
  postMessage({ job, test: selfTest(phrases) });
};
