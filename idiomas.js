/* The menu in the guest's language. Spanish is the source: every text is looked up by its
   Spanish original, so an untranslated (or since changed) text simply shows in Spanish.
   Buttons and messages are translated here; each restaurant's own texts are translated in
   the panel and kept next to them (i18n: {en: {"texto en español": "text"}}).
   The staff screens and what reaches the kitchen are always in Spanish. */
window.Idioma=(()=>{
const NAMES={es:'Español',en:'English',fr:'Français',de:'Deutsch'};
const LOCALE={es:'es-ES',en:'en-IE',fr:'fr-FR',de:'de-DE'};
// [Spanish, English, French, German]
const TX=[
// menu
['Carta','Menu','Carte','Speisekarte'],
['Idioma','Language','Langue','Sprache'],
['Desliza hacia arriba','Swipe up','Glissez vers le haut','Nach oben wischen'],
['Entrar a la carta','Open the menu','Ouvrir la carte','Speisekarte öffnen'],
['Ver pedido','View order','Voir la commande','Bestellung ansehen'],
['Horario','Opening hours','Horaires','Öffnungszeiten'],
['Dónde estamos','Where we are','Où nous trouver','So finden Sie uns'],
['Cómo llegar','Get directions','Itinéraire','Route anzeigen'],
['Síguenos','Follow us','Suivez-nous','Folgen Sie uns'],
['Aviso legal','Legal notice','Mentions légales','Impressum'],
['Privacidad','Privacy','Confidentialité','Datenschutz'],
['Este texto legal solo está disponible en español.','This legal text is only available in Spanish.','Ce texte légal est disponible uniquement en espagnol.','Dieser Rechtstext ist nur auf Spanisch verfügbar.'],
['Ver el spot de {x}','Watch the video of {x}','Voir la vidéo : {x}','Video ansehen: {x}'],
['Agotado hoy','Sold out today','Épuisé aujourd’hui','Heute ausverkauft'],
['Añadir','Add','Ajouter','Hinzufügen'],
['Añadir {x}','Add {x}','Ajouter {x}','{x} hinzufügen'],
['Añadido: {x}','Added: {x}','Ajouté : {x}','Hinzugefügt: {x}'],
['Cerrar','Close','Fermer','Schließen'],
['Plato anterior','Previous dish','Plat précédent','Vorheriges Gericht'],
['Plato siguiente','Next dish','Plat suivant','Nächstes Gericht'],
['Silenciar música','Mute music','Couper la musique','Musik aus'],
['Activar música','Play music','Activer la musique','Musik an'],
['← → más platos · ↓ volver a la carta','← → more dishes · ↓ back to the menu','← → autres plats · ↓ retour à la carte','← → weitere Gerichte · ↓ zur Karte'],
// options
['Elige una','Choose one','Un choix obligatoire','Bitte eine wählen'],
['Opcional','Optional','Facultatif','Optional'],
['Falta elegir: {x}','Please choose: {x}','À choisir : {x}','Bitte wählen: {x}'],
['Este plato acaba de cambiar. Ciérralo y vuelve a abrirlo.','This dish has just changed. Close it and open it again.','Ce plat vient de changer. Fermez-le et rouvrez-le.','Dieses Gericht wurde gerade geändert. Bitte schließen und erneut öffnen.'],
// allergens and diets
['Alérgenos','Allergens','Allergènes','Allergene'],
['Sin alérgenos declarados','No declared allergens','Aucun allergène déclaré','Keine deklarierten Allergene'],
['Marca lo que no puedes tomar y te señalamos los platos que lo contienen.','Select what you can’t have and we’ll flag the dishes that contain it.','Cochez ce que vous ne pouvez pas consommer : nous signalons les plats qui en contiennent.','Wählen Sie aus, was Sie nicht essen dürfen – wir kennzeichnen die betreffenden Gerichte.'],
['{a} de {b} platos no llevan lo que has marcado.','{a} of {b} dishes don’t contain what you selected.','{a} plats sur {b} ne contiennent pas ce que vous avez coché.','{a} von {b} Gerichten enthalten nichts davon.'],
['Sin filtro: se muestran todos los platos.','No filter: all dishes are shown.','Sans filtre : tous les plats sont affichés.','Kein Filter: Alle Gerichte werden angezeigt.'],
['Quitar filtro','Clear filter','Retirer le filtre','Filter löschen'],
['Ver la carta','See the menu','Voir la carte','Zur Karte'],
['Información según el Reglamento (UE) 1169/2011. Las recetas pueden tener trazas: si tienes una alergia grave, avisa al personal antes de pedir.','Information according to Regulation (EU) 1169/2011. Dishes may contain traces: if you have a severe allergy, tell the staff before ordering.','Informations conformes au règlement (UE) 1169/2011. Des traces sont possibles : en cas d’allergie grave, prévenez le personnel avant de commander.','Angaben gemäß Verordnung (EU) 1169/2011. Spuren sind möglich: Bei schweren Allergien bitte vor der Bestellung das Personal informieren.'],
['Cada plato indica cuáles de los 14 alérgenos de declaración obligatoria contiene, según el Reglamento (UE) 1169/2011.','Each dish shows which of the 14 allergens that must be declared it contains, according to Regulation (EU) 1169/2011.','Chaque plat indique lesquels des 14 allergènes à déclaration obligatoire il contient, conformément au règlement (UE) 1169/2011.','Bei jedem Gericht ist angegeben, welche der 14 kennzeichnungspflichtigen Allergene es enthält, gemäß Verordnung (EU) 1169/2011.'],
['En la cocina se trabaja con todos estos alérgenos, por lo que puede haber trazas. Si tienes una alergia o intolerancia grave, avisa al personal antes de pedir.','All these allergens are used in our kitchen, so traces are possible. If you have a severe allergy or intolerance, tell the staff before ordering.','Tous ces allergènes sont utilisés en cuisine : des traces sont possibles. En cas d’allergie ou d’intolérance grave, prévenez le personnel avant de commander.','In der Küche werden alle diese Allergene verarbeitet, daher sind Spuren möglich. Bei schweren Allergien oder Unverträglichkeiten bitte vor der Bestellung das Personal informieren.'],
['Con «{x}»: {y}','With “{x}”: {y}','Avec « {x} » : {y}','Mit „{x}“: {y}'],
['Gluten','Gluten','Gluten','Gluten'],
['Crustáceos','Crustaceans','Crustacés','Krebstiere'],
['Huevo','Egg','Œuf','Ei'],
['Pescado','Fish','Poisson','Fisch'],
['Cacahuetes','Peanuts','Arachides','Erdnüsse'],
['Soja','Soya','Soja','Soja'],
['Leche','Milk','Lait','Milch'],
['Frutos de cáscara','Tree nuts','Fruits à coque','Schalenfrüchte'],
['Apio','Celery','Céleri','Sellerie'],
['Mostaza','Mustard','Moutarde','Senf'],
['Sésamo','Sesame','Sésame','Sesam'],
['Sulfitos','Sulphites','Sulfites','Sulfite'],
['Altramuces','Lupin','Lupin','Lupinen'],
['Moluscos','Molluscs','Mollusques','Weichtiere'],
['Vegano','Vegan','Végan','Vegan'],
['Vegetariano','Vegetarian','Végétarien','Vegetarisch'],
['Sin gluten','Gluten-free','Sans gluten','Glutenfrei'],
['Sin lactosa','Lactose-free','Sans lactose','Laktosefrei'],
['Picante','Spicy','Épicé','Scharf'],
['Muy picante','Very spicy','Très épicé','Sehr scharf'],
['Producto local','Local produce','Produit local','Regional'],
['Casero','Homemade','Fait maison','Hausgemacht'],
['Halal','Halal','Halal','Halal'],
// order
['Mesa','Table','Table','Tisch'],
['Tu pedido','Your order','Votre commande','Ihre Bestellung'],
['Pedido','Order','Commande','Bestellung'],
['Total','Total','Total','Gesamt'],
['Quitar uno','Remove one','En retirer un','Eins weniger'],
['Añadir uno','Add one','En ajouter un','Eins mehr'],
['Aún no has añadido nada. Toca + en cualquier plato.','You haven’t added anything yet. Tap + on any dish.','Vous n’avez encore rien ajouté. Touchez + sur un plat.','Noch nichts ausgewählt. Tippen Sie bei einem Gericht auf +.'],
['Número de mesa','Table number','Numéro de table','Tischnummer'],
['Lo pone en tu mesa','It’s on your table','Indiqué sur votre table','Steht auf Ihrem Tisch'],
['Notas para cocina','Notes for the kitchen','Remarques pour la cuisine','Hinweise für die Küche'],
['(opcional)','(optional)','(facultatif)','(optional)'],
['Sin cebolla, alergias, punto de la carne…','No onion, allergies, how you like your meat…','Sans oignon, allergies, cuisson de la viande…','Ohne Zwiebeln, Allergien, Garstufe …'],
['Enviar a cocina','Send to the kitchen','Envoyer en cuisine','An die Küche senden'],
['Enviando…','Sending…','Envoi…','Wird gesendet …'],
['¡Pedido enviado!','Order sent!','Commande envoyée !','Bestellung gesendet!'],
['La cocina ya lo tiene.','The kitchen has it.','La cuisine l’a reçue.','Die Küche hat sie erhalten.'],
['El precio de algún plato ha cambiado desde que abriste la carta. Este es el total correcto.','The price of a dish has changed since you opened the menu. This is the correct total.','Le prix d’un plat a changé depuis l’ouverture de la carte. Voici le total correct.','Ein Preis hat sich geändert, seit Sie die Karte geöffnet haben. Dies ist der richtige Gesamtbetrag.'],
['Seguir viendo la carta','Back to the menu','Revenir à la carte','Zurück zur Karte'],
['Recibido en cocina','Received','Reçue en cuisine','Eingegangen'],
['Sirviéndose','Being served','En cours de service','Wird serviert'],
['Servido','Served','Servie','Serviert'],
['Revisa el número: las mesas van de la 1 a la {n}','Check the number: tables go from 1 to {n}','Vérifiez le numéro : les tables vont de 1 à {n}','Bitte Nummer prüfen: Es gibt die Tische 1 bis {n}'],
['Escribe tu número de mesa','Enter your table number','Indiquez votre numéro de table','Bitte Tischnummer eingeben'],
['No se ha podido enviar. Comprueba la conexión e inténtalo otra vez.','It couldn’t be sent. Check your connection and try again.','Échec de l’envoi. Vérifiez la connexion et réessayez.','Senden fehlgeschlagen. Bitte Verbindung prüfen und erneut versuchen.'],
['Modo demostración: se guarda solo en este dispositivo. En el servicio real llega al restaurante al instante.','Demo mode: saved on this device only. In real service it reaches the restaurant instantly.','Mode démo : enregistré uniquement sur cet appareil. En service réel, le restaurant le reçoit aussitôt.','Demo-Modus: wird nur auf diesem Gerät gespeichert. Im echten Betrieb kommt es sofort im Restaurant an.'],
['Escanea el QR de tu mesa','Scan the QR code on your table','Scannez le QR code de votre table','Scannen Sie den QR-Code auf Ihrem Tisch'],
['Para enviar el pedido a cocina, abre la carta con la cámara del móvil desde el QR que hay en tu mesa.','To send your order, open the menu by scanning the QR code on your table with your phone’s camera.','Pour envoyer la commande, ouvrez la carte en scannant le QR code de votre table avec l’appareil photo.','Um zu bestellen, öffnen Sie die Karte bitte über den QR-Code auf Ihrem Tisch.'],
// calls
['Avisar al personal','Call the staff','Appeler le personnel','Personal rufen'],
['Para avisar, abre la carta con la cámara del móvil desde el QR que hay en tu mesa.','To call the staff, open the menu by scanning the QR code on your table with your phone’s camera.','Pour appeler, ouvrez la carte en scannant le QR code de votre table avec l’appareil photo.','Um das Personal zu rufen, öffnen Sie die Karte bitte über den QR-Code auf Ihrem Tisch.'],
['Llamar al camarero','Call the waiter','Appeler le serveur','Bedienung rufen'],
['Pedir la cuenta','Ask for the bill','Demander l’addition','Rechnung bitte'],
['Camarero avisado. Ahora van a tu mesa.','Waiter called. Someone will be with you shortly.','Serveur prévenu. On arrive à votre table.','Bedienung gerufen. Es kommt gleich jemand.'],
['Cuenta pedida. Ahora van a tu mesa.','Bill requested. Someone will be with you shortly.','Addition demandée. On arrive à votre table.','Rechnung angefordert. Es kommt gleich jemand.'],
['No se ha podido avisar. Comprueba la conexión e inténtalo otra vez.','The call couldn’t be sent. Check your connection and try again.','Échec de l’appel. Vérifiez la connexion et réessayez.','Ruf fehlgeschlagen. Bitte Verbindung prüfen und erneut versuchen.']
];
// what the server answers when it can't take an order (supabase/migrations); {x} is dish names or a number
const SRV=[
['El pedido no es válido.','The order isn’t valid.','La commande n’est pas valide.','Die Bestellung ist ungültig.'],
['El pedido está vacío o es demasiado largo.','The order is empty or too long.','La commande est vide ou trop longue.','Die Bestellung ist leer oder zu lang.'],
['Revisa las cantidades del pedido.','Check the quantities in your order.','Vérifiez les quantités de la commande.','Bitte prüfen Sie die Mengen.'],
['Ahora mismo no se puede pedir desde la carta.','Ordering from the menu isn’t available right now.','Il n’est pas possible de commander depuis la carte pour le moment.','Bestellen über die Karte ist momentan nicht möglich.'],
['Ahora mismo no se puede avisar desde la carta. Llama al personal, por favor.','Calls from the menu aren’t available right now. Please ask the staff.','L’appel depuis la carte n’est pas disponible. Adressez-vous au personnel.','Rufen über die Karte ist momentan nicht möglich. Bitte wenden Sie sich an das Personal.'],
['Revisa el número de mesa: van de la 1 a la {x}.','Check the table number: they go from 1 to {x}.','Vérifiez le numéro de table : de 1 à {x}.','Bitte Tischnummer prüfen: Es gibt 1 bis {x}.'],
['Este QR ya no sirve. Escanea otra vez el de tu mesa o avisa al personal.','This QR code is no longer valid. Scan the one on your table again or ask the staff.','Ce QR code n’est plus valable. Scannez à nouveau celui de votre table ou adressez-vous au personnel.','Dieser QR-Code ist nicht mehr gültig. Bitte scannen Sie den auf Ihrem Tisch erneut oder fragen Sie das Personal.'],
['Hay demasiados pedidos seguidos. Avisa al personal, por favor.','Too many orders in a row. Please ask the staff.','Trop de commandes à la suite. Adressez-vous au personnel.','Zu viele Bestellungen hintereinander. Bitte wenden Sie sich an das Personal.'],
['Ya no queda: {x}. Quítalo del pedido y vuelve a enviarlo.','Sold out: {x}. Remove it from your order and send it again.','Épuisé : {x}. Retirez-le de la commande et renvoyez-la.','Ausverkauft: {x}. Bitte aus der Bestellung entfernen und erneut senden.'],
['Hay que elegir otra vez las opciones de: {x}. Quítalo del pedido y vuelve a añadirlo.','Please choose the options again for: {x}. Remove it from your order and add it again.','Choisissez à nouveau les options de : {x}. Retirez-le de la commande et ajoutez-le à nouveau.','Bitte Optionen neu wählen für: {x}. Entfernen Sie es und fügen Sie es erneut hinzu.']
];
const ORDER=['es','en','fr','de'],D={};
[...TX,...SRV].forEach(r=>{D[r[0]]=r});
const I={NAMES,D,on:[],lang:'es'};
const fill=(s,p)=>p?s.replace(/\{(\w+)\}/g,(m,k)=>p[k]==null?m:p[k]):s;
I.T=(s,p)=>fill((D[s]||[])[ORDER.indexOf(I.lang)]||s,p);
// a restaurant's own text, from the translations kept with it
I.tr=(i18n,s)=>{const m=I.lang!=='es'&&i18n&&i18n[I.lang];return m&&typeof m[s]==='string'&&m[s]||s};
I.locale=()=>LOCALE[I.lang];
// a message from the server, with the dish names in it translated too
I.server=(msg,name=x=>x)=>{for(const [es] of SRV){const [a,b]=es.split('{x}');
  if(b===undefined?msg===es:msg.startsWith(a)&&msg.endsWith(b))return I.T(es,b===undefined?null:{x:msg.slice(a.length,msg.length-b.length).split(', ').map(name).join(', ')})}
  return msg};
// which languages this restaurant offers, and the one for this guest: the one they chose
// before, or their phone's (English for anyone else, if there is one)
let chosen=null;try{chosen=localStorage.getItem('ig-lang')}catch(e){}
I.setup=(aj,fixed)=>{const on=(aj&&aj.idiomas)||{};I.on=ORDER.filter(l=>l!=='es'&&on[l]===true);
  const ok=l=>l==='es'||I.on.includes(l);
  if(fixed||!I.on.length)I.lang='es';
  else if(ok(chosen))I.lang=chosen;
  else{const nav=(navigator.languages||[navigator.language||'es']).map(l=>String(l).slice(0,2).toLowerCase()).map(l=>['ca','gl','eu'].includes(l)?'es':l);
    I.lang=nav.find(ok)||(ok('en')?'en':'es')}
  document.documentElement.lang=I.lang};
I.choose=l=>{chosen=l;try{localStorage.setItem('ig-lang',l)}catch(e){}};
// fixed texts of the page: data-t is the text, data-ta the label for screen readers
I.paint=()=>{document.querySelectorAll('[data-t]').forEach(e=>{e.textContent=I.T(e.dataset.t)});
  document.querySelectorAll('[data-ta]').forEach(e=>e.setAttribute('aria-label',I.T(e.dataset.ta)))};
return I;
})();
