/* Same-origin, single-threaded inference. A match only suggests a read-only topic. */
const examples = {
  home:['Where do you call home?', 'Which star system did you grow up in?'],
  homesick:['Do you miss your home?', 'Do you ever long for familiar faces back home?'],
  duty:['What is your current assignment?', 'What brings your ship to these parts?', 'What occupies your crew these days?'],
  opinion:['How do you feel about the Klingons?', 'What is your impression of the Romulans?'],
  recognize:['Do you recognize my ship?', 'Does my ship look familiar to you?', 'Have our paths crossed before?'],
  cargo:['What freight do you have aboard?', 'What is in your hold?'],
  route:['Where is this ship headed next?', 'Which port are you sailing for?'],
  rumor:['Have you heard any rumors?', 'Any leads on strange relics?'],
  damage:['Is your hull in good shape?', 'Is your ship damaged?'],
  other:['Who won the football game?', 'What color is your shirt?', 'Tell me a joke.', 'Fire weapons at that ship.', 'Will you surrender to me?', 'Sell me all of your fuel.', 'What should I cook for dinner?']
};

async function start() {
  const root = new URL('captain-language/v1/', self.location.href).href;
  const {env,pipeline} = await import(root + 'runtime/transformers.min.js');
  env.allowRemoteModels = false;
  env.localModelPath = root;
  env.backends.onnx.wasm.wasmPaths = root + 'runtime/';
  env.backends.onnx.wasm.numThreads = 1;
  const response = await fetch(root + 'model/minilm-architecture.json');
  if (!response.ok) throw Error('Captain language model metadata is unavailable.');
  const config = await response.json();
  const embed = await pipeline('feature-extraction','model',{quantized:true,config});
  const options = {pooling:'mean', normalize:true};
  const labels = Object.entries(examples).flatMap(([intent, samples]) => samples.map(text => ({intent,text})));
  const anchors = await embed(labels.map(sample => sample.text),options);
  const width = anchors.dims.at(-1);
  self.onmessage = async ({data:{id,text}}) => {
    try {
      const vector = (await embed(text,options)).data;
      const scores = new Map();
      for (let i=0; i<labels.length; i++) {
        let dot = 0;
        for (let j=0; j<width; j++) dot += vector[j] * anchors.data[i*width+j];
        const intent = labels[i].intent;
        scores.set(intent, Math.max(scores.get(intent) ?? -1,dot));
      }
      const [[best,score],[second,runnerUp]] = [...scores].sort((a,b) => b[1]-a[1]);
      const sameSubject = [best,second].every(label => label === 'home' || label === 'homesick');
      const confident = score >= .52 && (sameSubject || score-runnerUp >= .055);
      self.postMessage({id,intent:confident && best !== 'other' ? best : null});
    } catch { self.postMessage({id,intent:null}); }
  };
  self.postMessage({ready:true});
}
start().catch(() => self.postMessage({failed:true}));
