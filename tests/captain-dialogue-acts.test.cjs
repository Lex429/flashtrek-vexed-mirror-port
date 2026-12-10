const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = readFileSync(path.join(__dirname, '../html-games/broken-mirror-port/mirror-hails/dialogue-acts.js'), 'utf8');
function captain(status = {}, peace = false) {
  const window = {
    nativeCaptainConversation: {answer: (s, ref, st, text) => ({text, memory:{}})},
    nativeCaptainVoices: {profile: () => 2},
    nativeShipComms: {ceasefireFor: () => peace}
  };
  vm.runInNewContext(source, {window});
  const st = {target:{entity:{}}, disabled:true, contact:{}, ...status};
  return text => {
    const turn = window.nativeCaptainConversation.answer({}, {category:'civilian'}, st, text);
    assert.equal(turn.action, undefined);
    st.contact.chat = turn.memory;
    return turn;
  };
}

test('repair or raid is a choice in either order across fight, truce and return hails', () => {
  for (const q of ['Do you want help, or do you want me to raid you?', 'Now do you want me to raid you, or do you want me to help repair your ship?', 'Want repairs or a raid?']) {
    assert.equal(captain()(q).memory.stage, 'review');
    assert.match(captain({fighting:true, terms:{personal:{times:{hit:0}}}})(q).text, /weapons hit us/);
    assert.match(captain({}, true)(q).text, /ceasefire stands/);
    assert.match(captain({terms:{personal:{times:{help:0}}}})(q).text, /remember/);
    assert.match(captain({disabled:false})(q).text, /Neither/);
  }
});

test('assistance remembers follow-ups and distinguishes who needs help', () => {
  const ask = captain();
  assert.equal(ask('Can you fix my ship?').memory.act, 'request');
  assert.equal(ask('Need a hand?').memory.act, 'offer');
  assert.equal(ask('Why?').memory.act, 'explain');
  assert.equal(ask('Can we board unarmed?').memory.act, 'counteroffer');
  assert.equal(ask('Do the other one').memory.act, 'clarify');
  assert.equal(ask('Can I send them now?').memory.stage, 'review');
  assert.equal(ask('No thanks').memory.topic, undefined);
  assert.equal(ask('Why?').text, 'Why?');
});

test('hypothetical, denial and topic change leave game actions alone', () => {
  const ask = captain();
  assert.equal(ask('What if I raid you?').memory.act, 'hypothetical');
  assert.equal(ask('I won’t board you').memory.act, 'inform');
  assert.equal(ask('Forget the deal. Where are you headed?').text, 'Where are you headed?');
  assert.match(ask('Does our ceasefire still hold?').text, /no standing ceasefire/);
});
