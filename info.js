/* Allergens and legal details for the menu.
   The 14 allergens are the ones EU Regulation 1169/2011 requires restaurants to declare.
   The restaurant must check every dish against its own recipes before going live:
   the lists below are for the demo menu. */
window.ALG=[
 ['gluten','Gluten'],['crustaceos','Crustáceos'],['huevo','Huevo'],['pescado','Pescado'],
 ['cacahuetes','Cacahuetes'],['soja','Soja'],['leche','Leche'],['frutos','Frutos de cáscara'],
 ['apio','Apio'],['mostaza','Mostaza'],['sesamo','Sésamo'],['sulfitos','Sulfitos'],
 ['altramuces','Altramuces'],['moluscos','Moluscos']
];
window.DISH_ALG={
 tortilla:['huevo'],
 croquetas:['gluten','huevo','leche'],
 bravas:['huevo'],
 montaditos:['gluten'],
 albondigas:['gluten','huevo'],
 tabla:['gluten','leche','sulfitos'],
 sarten:['sulfitos'],
 bastones:['gluten','huevo','leche'],
 ignicion:['gluten','huevo','leche','mostaza','sesamo'],
 smash:['gluten','huevo','leche','mostaza','sesamo','sulfitos'],
 bbq:['gluten','huevo','leche','mostaza','sesamo','sulfitos'],
 cascada:['gluten','huevo','leche','sesamo'],
 pulled:['gluten','huevo','leche','mostaza','sesamo'],
 roja:['gluten','huevo','sesamo'],
 clasica:['gluten','huevo','leche','mostaza','sesamo'],
 sliders:['gluten','huevo','leche','mostaza','sesamo'],
 difuoco:['gluten','leche'],
 dop:['gluten','leche'],
 diavola:['gluten','leche','sulfitos'],
 salami:['gluten','leche','sulfitos'],
 pbbq:['gluten','leche','mostaza'],
 medi:['gluten','leche'],
 burrata:['gluten','leche','sulfitos'],
 quesos:['gluten','leche'],
 basilico:['gluten','leche','frutos'],
 napoli:['gluten','pescado'],
 chuleton:[],
 picanha:[],
 costillas:['mostaza','sulfitos'],
 espada:[],
 brisket:[],
 parrillada:['sulfitos'],
 valenciana:[],
 fideua:['gluten','crustaceos','huevo','pescado'],
 marinero:['crustaceos','pescado','moluscos'],
 mejillones:['moluscos','sulfitos'],
 gambas:['crustaceos','sulfitos'],
 caldereta:['crustaceos','pescado','moluscos'],
 volcan:['gluten','huevo','soja','leche'],
 coulant:['gluten','huevo','soja','leche'],
 cheesecake:['gluten','huevo','leche'],
 fresas:['gluten','huevo','leche'],
 brownie:['gluten','huevo','leche'],
 chocolate:['gluten','soja','leche'],
 neon:[],
 oldfashioned:[],
 negroni:['sulfitos'],
 sour:['huevo'],
 clover:['huevo'],
 mezcal:[]
};
// The restaurant's legal details, shown in the legal notice and the privacy policy.
// Fill these in for each restaurant: anything left in [brackets] shows as it is.
window.LEGAL={
 nombre:'ÍGNEO',
 titular:'[Razón social del restaurante]',
 nif:'[NIF / CIF]',
 domicilio:'[Dirección completa]',
 email:'[email de contacto]',
 telefono:'[teléfono]',
 registro:'[Datos del Registro Mercantil, si es una sociedad]',
 conservacion:'30 días después de la fecha de la reserva'
};
