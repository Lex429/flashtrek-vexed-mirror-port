/* Calendar skips and NPC jobs share the saved gameplay clock. */
(() => {
  'use strict';
  const secondsPerDay=120;
  // Earth time uses the original release month, day and Eastern time in the campaign year.
  const campaignStartUtc=Date.UTC(2365,4,21,19,54);
  const earthFormatter=new Intl.DateTimeFormat('en-US',{
    timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',
    hour:'numeric',minute:'2-digit',hour12:true
  });
  function elapsedMinutes(state){
    const wholeDays=Math.max(0,(Number(state.day)||1)-1);
    const completedTicks=Number(state.populationDayFraction)||0;
    const partialTick=(Number(state.populationClock)||0)/secondsPerDay;
    return Math.max(0,Math.floor((wholeDays+completedTicks+partialTick)*1440+1e-7));
  }
  function earthDate(minutes,startUtc=campaignStartUtc){
    return earthFormatter.format(startUtc+minutes*60000)+' ET';
  }
  function stardate(day){
    // The Flash game starts at 2903.3 and rolls from .99 to .1.
    const ticks=2+Math.max(0,Math.floor(day||1)-1);
    return (2903+Math.floor(ticks/99))+'.'+(ticks%99+1);
  }
  function advanceDays(state,days,random=Math.random){
    days=Math.max(0,Number(days)||0);
    if(!state||!Number.isFinite(days)||!days||window.nativeSimulation.blocked())return 0;
    if(window.nativeSimulationFrame?.transitionReady&&!window.nativeSimulationFrame.transitionReady(state))return 0;
    if(window.nativeShipCloak?.active(state))window.nativeShipCloak.deactivate(state,state,'Cloak disengaged for transit');
    const elapsed=window.nativeSimulation.advance(state,days*secondsPerDay);
    if(!elapsed)return 0;
    state.day=(Number(state.day)||0)+days;
    window.nativeShipCloak?.advance(state,elapsed);
    window.nativeAsteroidMotion?.advance(state,elapsed);
    window.nativePopulation?.advanceDays(state,days,random);
    // Scheduling owners retain any bounded catch-up debt in the save.
    window.nativeSolEconomy?.advance(state,elapsed);
    window.nativeCivilianTraffic?.advance(state,elapsed);
    window.nativeShipConstruction?.advance(state,elapsed);
    return elapsed;
  }
  // Warp has already advanced the saved clock. Drain only overdue scheduled
  // freight/production through its owner; civilian scheduling retains its bounded
  // saved deadlines. Never integrate another second or discard debt.
  function settleTransit(state,{maxPasses=4096}={}){
    if(window.nativeSimulation.blocked())throw Error('Transit calendar preparation is paused.');
    const at=window.nativeSimulation.seconds(state);let passes=0;
    const pending=()=>window.nativeSolEconomy.calendarPending(state);
    while(pending()&&passes++<maxPasses){
      window.nativeSimulationFrame?.begin(state);
      try{window.nativeSolEconomy.settleCalendar(state);}
      finally{window.nativeSimulationFrame?.end(state);}
    }
    if(window.nativeSimulation.seconds(state)!==at)throw Error('Transit preparation changed the saved clock.');
    if(pending())throw Error('Destination calendar preparation is still busy. Retry the journey.');
    return {passes,seconds:at,pending:false};
  }
  window.nativeWorldTime=Object.freeze({secondsPerDay,campaignStartUtc,elapsedMinutes,earthDate,stardate,advanceDays,settleTransit});
})();
