/* Unrelated browser suites acknowledge the new first-discovery card explicitly. */
addEventListener('native-orediscoverychange',event=>{
 if(event.detail.active)queueMicrotask(()=>document.querySelector('#ore-discovery [data-ore-discovery-continue]')?.click());
});
