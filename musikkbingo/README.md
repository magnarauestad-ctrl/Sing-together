# Musikkbingo

Åpne `index.html` i en nettleser. Ingen installasjon, pålogging eller server er nødvendig.

## Spilleliste fra Spotify

Spotify forbyr spill i utviklerplattformens regler, så programmet kobler seg ikke direkte til Spotify-API-et eller leser en spillelistelenke.

### Exportify

1. Åpne [Exportify](https://exportify.app/), velg **Get Started** og logg inn hos Spotify. Les tilgangene før du eventuelt godkjenner.
2. Velg engelsk språk i Exportify og trykk **Export** ved spillelisten. Importer den nedlastede CSV-filen i Musikkbingo. Når en sang har flere artister, bruker bingoarket bare den første artisten sammen med tittelen.
3. Velg listen og trykk **Bruk denne spillelisten**. Filen leses lokalt og sendes ikke til Exportify av Musikkbingo.

Exportify er en tredjepart. Ifølge [kildekoden](https://github.com/watsonbox/exportify/blob/master/src/auth.ts) ber den om lesetilgang til private og samarbeidende spillelister og musikkbiblioteket, og bruker Spotifys innlogging. Gå gjennom tillatelsene som vises. Du kan [fjerne appens tilgang hos Spotify](https://www.spotify.com/account/apps/) etterpå. Vi kan ikke garantere sikkerheten til tredjepartstjenester.

### Spotifys kontodata

Alternativt kan du bruke din egen dataeksport:

1. Åpne [Spotifys personverninnstillinger](https://www.spotify.com/account/privacy/) og be om **kontodata**. Det kan ta tid før dataene er klare.
2. Last ned og pakk ut ZIP-filen når Spotify gir beskjed. Velg bare spillelistefilene `Playlist1.json`, `Playlist2.json` osv. i programmet – ikke hele arkivet, som kan inneholde personlig informasjon.
3. Velg spillelisten i menyen og trykk **Bruk denne spillelisten**. Podkaster og andre oppføringer uten sangtittel hoppes over. Når eksporten viser flere artister, brukes den første.

Alternativt kan du skrive eller lime inn én sang per linje. Spotify kan kopiere spor som lenker snarere enn titler; slike lenker kan ikke brukes direkte.

Lange sangtitler forkortes som standard på bingoarkene ved å fjerne enkelte kjente utgivelsesdetaljer, for eksempel «Remastered» eller «Radio Edit». Oppføringer over 120 tegn kan også avkortes med «…», med plass til både tittel og artist når disse er atskilt med « – ». Kontroller at sangene fortsatt er gjenkjennelige. Forkortinger som ville gitt like oppføringer, unngås. Sanglisten endres ikke. Etter generering kan du se hvilke titler som ble forkortet; du kan også slå av funksjonen eller redigere sanglisten selv. Hvis forkorting er slått av, eller en forkorting ville gitt like oppføringer, må en oppføring over 120 tegn kortes ned manuelt.

Som standard fordeles siste nødvendige sang for fullt brett utover spillelisten. Ved vanlig tilfeldig trekking inneholder 24 av 54 sanger hvert ark, så i gjennomsnitt rundt 11 av 24 ark har med den siste sangen og kan fullføre samtidig på den. Med denne innstillingen får 24 ulike ark og 54 sanger forskjellige sluttpunkt, så lenge dere spiller i samme rekkefølge som sanglisten. Slå av Shuffle i Spotify for at dette skal virke. Med Shuffle på, fjern haken ved **Spre full-brett-vinnerne utover spillelisten**; da brukes vanlig tilfeldig trekking av sanger til hvert ark. Hvis det er færre mulige sluttpunkt enn ark, kan flere ark fortsatt ende på samme sang. Hvis spillelisten bare har akkurat nok sanger til et fullt brett, er det ikke mulig å spre sluttidspunktene.

Sangtekstene på bingoarkene har minst 9 pkt ved utskrift og minst 11 px i forhåndsvisningen, slik at de er lettere å lese. Svært lange titler kan derfor gå over flere linjer; bruk forkorting eller rediger sanglisten hvis teksten ikke får plass i en rute. Velg rutenett og antall, trykk **Lag bingoark**, og velg **Skriv ut / lagre PDF**. I utskriftsdialogen velger du A4 og skriver eller lagrer som PDF. Hvert ark er én side. På 3 × 3 og 5 × 5 er midtruten fri; på 4 × 4 inneholder alle rutene sanger. Spillelisten spilles separat i en musikkspiller.

For 5 × 5 er **50–60 ulike sanger** et godt utgangspunkt. Minst 24 er nødvendig, men da inneholder alle arkene de samme sangene i ulik rekkefølge. Kortere spillelister gir mer overlapp, mens lengre lister vanligvis gir en lengre runde. Spilletid avhenger blant annet av antall spillere, om dere spiller om én rekke eller fullt brett og hvor lenge hver sang spilles. [Bingofy foreslår 50–60](https://www.bingofy.co/blog/how-many-songs-for-music-bingo) for 5 × 5, mens [Bingotastic foreslår 50–75](https://www.bingotastic.com/music-bingo/).

Ingen spilleliste eller annen informasjon sendes fra programmet over nettet. Sanger behandles i nettleserens minne og forsvinner når siden lastes på nytt.
