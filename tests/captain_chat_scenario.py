"""Exercise a typed hail through the real ship console and persisted Continue flow."""
def run(page, browser_context, out, touch=False, model=False):
    message = page.locator('[data-chat-input]')
    transcript = page.locator('.comms-transcript')
    replies = transcript.locator('p.incoming span')

    def ask(text, click=False):
        count = replies.count()
        message.fill(text)
        if click:
            send=page.locator('.comms-compose button')
            send.tap() if touch else send.click()
        else:
            message.press('Enter')
        replies.nth(count).wait_for(timeout=5000)
        assert replies.count() == count + 1
        assert message.input_value() == ''
        return replies.last.inner_text()

    if not model:
        browser_context.route('**/captain-intents-worker.js*', lambda route: route.abort())
    page.locator('[data-comms-talk]').click()
    assert message.evaluate('n=>n===document.activeElement')
    if model:
        # The worker uses the released weights on this origin. Submit a paraphrase
        # that the deterministic phrases cannot resolve even before the first hail.
        page.wait_for_function('()=>nativeCaptainIntents.ready', timeout=90000)
        phrase = 'Does this vessel look familiar to you?'
        assert page.evaluate("""q=>nativeCaptainConversation.answer(__hailState,__hailRef,
          nativeShipComms.status(__hailState,__hailRef),q).unrecognized""", phrase)
        browser_context.set_offline(True)
        assert ask(phrase) == page.evaluate("nativeCaptainVoices.speak(__hailRef,'stranger')")
        assert page.evaluate("nativeCaptainIntents.match('What color are my socks?')") is None
        # A reply that finishes after the player leaves belongs to the closed hail.
        page.evaluate('''()=>{window.__matcher=nativeCaptainIntents;window.nativeCaptainIntents={
          ...__matcher,ready:true,match:()=>new Promise(done=>window.__finishMatch=done)};}''')
        message.fill(phrase)
        message.press('Enter')
        assert message.evaluate('n=>n.readOnly')
        count = page.evaluate('nativeShipComms.chatHistory(__hailState,__hailRef).length')
        page.locator('[data-comms-back]').click()
        page.locator('[data-comms-talk]').click()
        page.evaluate("()=>{window.nativeCaptainIntents=__matcher;__finishMatch('recognize')}")
        assert page.evaluate('nativeShipComms.chatHistory(__hailState,__hailRef).length') == count
        assert not message.evaluate('n=>n.readOnly')
    # Once the game is loaded, conversations run with the network disabled.
    before = page.evaluate('nativeSimulation.seconds(__hailState)')
    browser_context.set_offline(True)
    profile = page.evaluate('nativeCaptainVoices.profile(__hailRef)')
    assert profile == (2 if touch else 1)
    duty = ask('What are you doing out here?')
    reason = ask('Why?')
    assert 'Ore' in duty and 'Deliver ore to Earth' in reason, (duty,reason)
    assert 'Ore' in ask('What are you carrying?')
    assert ask('Next stop?')
    ask('Where are you from?')
    cargo = ask('What are you hauling?')
    # Captains can use different voices for the same reserved manifest row.
    assert 'Ore' in cargo and '2 t' in cargo and any(word in cargo.lower() for word in ('carrying', 'books', 'hold')), cargo
    assert ('Could sell you Food' if touch else 'I can offer you Food') in ask('Can I buy some?')
    assert '19 bars per ton' in ask('How much?', click=True)
    ask('Unfamiliar <captain & crew>?')
    assert '<captain & crew>' in transcript.inner_text()
    assert '19 bars per ton' in ask('Price?')
    assert page.evaluate('__hailState.solFreightHold[5]') == 3
    assert page.evaluate('__hailShip.fleetStores.stacks["freight:5"]') == 8
    assert not page.evaluate('nativeShipComms.status(__hailState,__hailRef).contact.tradeApproved')
    assert page.evaluate('nativeSimulation.seconds(__hailState)') == before
    for width, height in [(360,640), (390,844), (740,420), (1366,768)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_timeout(60)
        assert message.is_visible() and page.locator('.comms-compose button').is_visible()
        assert message.evaluate('n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.bottom<=innerHeight&&r.width>=100}')
        assert page.locator('.comms-compose button').evaluate('n=>n.getBoundingClientRect().right<=innerWidth')
        assert '19 bars per ton' in ask('How much?')
    page.screenshot(path=str(out/'captain-chat.png'))
    # Keep the player's draft and the transcript intact on failed durable writes.
    page.evaluate("""()=>{window.__chatSave=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:'Storage unavailable'})};}""")
    count = replies.count()
    message.fill('Any rumors?')
    message.press('Enter')
    assert message.input_value() == 'Any rumors?' and replies.count() == count
    assert 'Storage unavailable' in page.locator('.comms-notice').inner_text()
    page.evaluate('window.nativeSaveStorage=__chatSave')
    page.locator('[data-comms-back]').click()
    assert page.locator('[data-comms-action="trade"]').is_visible()
    page.locator('[data-comms-talk]').click()
    assert '19 bars per ton' in replies.last.inner_text()
    page.locator('[data-comms-back]').click()
    page.locator('[data-comms-action="trade"]').click()
    buy = page.locator('[data-comms-key="freight:5"][data-comms-trade="buy"]')
    while not buy.count():
        following = page.locator('[data-comms-page="next"]')
        assert following.is_enabled(), 'Food missing from the manifest'
        following.click()
    buy.click()
    assert page.evaluate('__hailShip.fleetStores.stacks["freight:5"]') == 7
    page.locator('[data-comms-back]').click()
    page.locator('[data-comms-talk]').click()
    receipt = ask('Have we traded before?')
    assert ('You took 1 t Food off us. Paid us 19 bars.' if touch else 'I sold you 1 t Food for 19 bars.') in receipt
    page.keyboard.press('Escape')
    assert page.locator('#ship-comms').is_hidden()
    browser_context.set_offline(False)
    page.reload()
    page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
    page.evaluate("""()=>{const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(s){window.__hailState=s;return restore(s);};}""")
    page.locator('[data-menu="continue"]').click()
    page.wait_for_function('()=>window.__hailState?.shipCommunications?.history?.length>0')
    page.wait_for_function('()=>document.body.classList.contains("playing")&&!nativeMenuTransition.snapshot().active')
    page.evaluate("""()=>{const s=__hailState,h=s.civilianTraffic.ships.find(v=>v.name==='SS Meridian');h.x=s.x+120;h.y=s.y;
      nativeNpcLives.refreshLocation(s,h);nativeShipSystems.refreshShip(s,h,'civilian');nativeCivilianTraffic.select(h.id);
      window.__hailRef=nativeShipComms.reference(nativeShipSystems.resolve(s,h.id,s.system));}""")
    page.locator('#space').focus()
    page.locator('#hailBtn').tap() if touch else page.keyboard.press('ControlLeft')
    page.locator('[data-comms-talk]').click()
    assert 'What are you hauling?' in transcript.inner_text()
    where = ask('Where was that?')
    assert where == ('Sol. Remember the place.' if touch else 'Sol. I can still put a pin in the chart for it.'), where
    assert ask('Do you remember me?') == receipt
    assert '19 bars per ton' in ask('How much for Food?')
    browser_context.set_offline(True)
    trust_reply = ask('Do you trust me?')
    assert ('We traded.' if touch else 'Your last deal cleared.') in trust_reply, trust_reply
    assert '19 bars per ton' in ask('How much?')
    # Age the previous deal in this fixture to model separate visits without
    # advancing moving ships while their real exchange console is paused.
    page.locator('[data-comms-back]').click()
    page.locator('[data-comms-action="trade"]').click()
    while not buy.count():
        page.locator('[data-comms-page="next"]').click()
    wallet = page.evaluate('__hailState.latinum')
    for _ in range(2):
        page.evaluate('''()=>{const s=__hailState, h=s.civilianTraffic.ships.find(ship=>ship.name==="SS Meridian");
          h.captainTrust.times.trade=nativeSimulation.seconds(s)-61;}''')
        assert '19 latinum' in buy.get_attribute('title')
        buy.click()
    assert page.evaluate('__hailState.latinum') == wallet - 38
    assert '18 latinum' in buy.get_attribute('title')
    if not touch:
        # The receipt stays on screen until the pointer enters a fresh preview.
        page.locator('#ship-comms-title').hover()
        buy.hover()
        notice = page.locator('.comms-notice')
        assert '18 per ton' in notice.inner_text(), notice.inner_text()
    page.locator('[data-comms-back]').click()
    page.locator('[data-comms-talk]').click()
    assert '18 bars per ton' in ask('How much for Food?')
    why = ask('Why that price?')
    assert ('Better rates' if touch else 'A little off') in why, why
    assert '18 bars per ton' in ask('How much?')
    page.locator('[data-comms-back]').click()
    page.locator('[data-comms-action="trade"]').click()
    while not buy.count():
        page.locator('[data-comms-page="next"]').click()
    buy.click()
    assert page.evaluate('__hailState.latinum') == wallet - 56
    page.locator('[data-comms-back]').click()
    page.locator('[data-comms-talk]').click()
    home = ask('Where do you call home?')
    assert ask('Miss it?') != home
    assert ask('How come?') != home
    assert ask('Which system?') == home
    opinion = ask('How do you feel about the Klingons?')
    subject = page.evaluate('nativeShipComms.status(__hailState,__hailRef).contact.chat')
    assert opinion and (subject.get('target') == 2 or subject.get('flag') == 2), (opinion, subject)
    authored = page.evaluate("""()=>{const a=nativeShipComms.status(__hailState,__hailRef);
        return window.nativeFactionAccounts?.find(e=>e.speaker===nativeFactionDefence.allegiance(a.target.entity) && e.target===2)?.opening;}""")
    if authored and subject.get('topic') == 'factionView':
        assert opinion == authored, opinion
    ask('Why?')
    assert 'Klingon Empire' not in ask('You mean me?')
    assert ask('Wait, you remember me?') != home
