---
name: Giveaway banner and price-step scarcity
description: Dec 10 owner wording for giveaway visitors and the spots-left / rate-lock lines under the price
type: feature
---
- Visitors whose src starts "giveaway" see a slim yellow banner (navy text, not a modal, no dismiss) on every /founding step until they reserve: "You're one step from entering the giveaway. Reserving your founding spot is free and is your entry." + "Rules" link to /giveaway/index.html (new tab). ES: "Estás a un paso de participar en el sorteo. Reservar tu lugar de fundador es gratis y es tu entrada." + "Reglas". It must not push the ZIP chips off the first phone screen (390×844).
- Their confirmation adds: "You're entered. Winner drawn January 5." ES: "Ya estás participando. El ganador se anuncia el 5 de enero."
- Price step, directly under the monthly price: "Only {N} founding spots left in {ZIP}" with N = 25 minus real non-test founding homes in that ZIP, shown at any real N (this replaces the "only at 10+ reserved" rule on the Price step; step 2 keeps it). Hidden if N is unknown; nothing new when full. Second line: "Your founding rate never goes up. No card to reserve." ES: "Quedan solo {N} lugares de fundador en {ZIP}" / "Tu tarifa de fundador nunca sube. No necesitas tarjeta para reservar." Small lock icon.
- Measured by the `giveaway_banner_view` event (by src).
