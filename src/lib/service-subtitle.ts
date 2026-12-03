export function serviceSubtitle(services: string[], es: boolean, future = false) {
 if(services.length>1) return es?'Tu hogar y sus servicios, atendidos.':'Your home and its services are handled.';
 if(services.includes('lawn')) return es?(future?'Tu jardín está en camino a lucir mejor.':'Tu jardín, cuidado como merece.'):(future?'Your yard is on the way to looking its best.':'Your yard is handled. Enjoy more life.');
 if(services.includes('cleaning')) return es?(future?'Tu hogar está en camino a sentirse más limpio.':'Tu hogar, limpio y cuidado.'):(future?'Your home is on the way to feeling cleaner.':'Your home is handled. Enjoy more life.');
 if(services.includes('detailing')) return es?'Tu auto, cuidado como merece.':'Your car is handled. Enjoy more life.';
 return es?'Tu hogar, atendido.':'Your home, handled.';
}