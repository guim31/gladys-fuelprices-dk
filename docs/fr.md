# Fuelprices.dk

Les prix des carburants et de la recharge dans les stations du **Danemark**,
par l’API de [Fuelprices.dk](https://fuelprices.dk), qui rassemble les prix
des compagnies pétrolières danoises (Circle K, F24, Go'on, Ingo, OIL!, OK, Q8,
Shell, Uno-X…). Sans lien avec Fuelprices.dk ni avec les compagnies.

Développée sans clé d’API : vos retours sont les bienvenus. L’intégration a
été écrite d’après la documentation publique de l’API et testée contre une
imitation fidèle de l’API : signalez sur le forum un produit de votre station
qui manquerait.

## Ce que vous obtenez

- Les stations autour de votre maison, listées dans l’onglet **Découverte** :
  ajoutez celles que vous utilisez, chacune devient un appareil avec ses prix.
- Un appareil **Carburant le moins cher – stations suivies** : pour chaque
  carburant suivi, le prix le plus bas parmi les stations ajoutées dans
  Gladys, et la station.
- Deux déclencheurs de scène, **Baisse du prix d’un carburant** et **Prix
  d’un carburant sous une valeur**, et un widget **Prix des carburants** pour
  le tableau de bord.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Un accès à Internet depuis Gladys.
- Un compte Fuelprices.dk gratuit : inscrivez-vous sur
  [https://fuelprices.dk/registrer](https://fuelprices.dk/registrer), la clé
  d’API arrive par e-mail.
- Votre maison placée dans Gladys (**Paramètres → Maisons**). À
  l’installation, Gladys vous demande l’autorisation de partager la position de
  la maison avec l’intégration : elle ne sert qu’à chercher les stations
  autour.

## Installation

Dans Gladys, **Intégrations → Installer depuis GitHub**, adresse
`https://github.com/guim31/gladys-fuelprices-dk`.

## Configuration

- **Clé d’API** : la clé reçue par e-mail (gardée comme secret).
- **Carburants à suivre** : sans plomb 92, sans plomb 95, sans plomb 98-100,
  gazole, gazole premium, gazole HVO, recharge AC et recharge rapide DC. Chaque
  compagnie nomme ses produits à sa façon (« Blyfri 95 », « 95 E10 »,
  « GoEasy Diesel Extra », « BIO100 DIESEL »…) : ils sont regroupés comme sur
  la carte de fuelprices.dk, et un carburant vaut le prix le plus bas des
  produits de ce groupe dans la station. Les carburants de recharge listent
  aussi les bornes (kr/kWh).
- **Compagnies** : les stations-service listées dans Découverte ; aucune
  cochée, toutes. Les opérateurs de recharge ne sont pas filtrés.
- **Rayon de recherche** : 1 à 30 km autour de la première maison placée dans
  Gladys (5 km par défaut).
- **Intervalle de mise à jour** : 30 à 1440 minutes (60 par défaut).
- **Langue des noms** : noms des appareils et fonctionnalités (figés à l’ajout
  d’un appareil), et textes des déclencheurs et de l’action.

## Appareils

### Station

Un appareil par station ajoutée depuis Découverte (les 50 plus proches sont
listées), au nom de la compagnie, de la station et de son adresse :

- un prix par carburant suivi que vend la station, en couronnes par litre (par
  kWh pour la recharge) ;
- **Dernière mise à jour des prix**, dans le fuseau horaire de Gladys.

### Carburant le moins cher

Pour chaque carburant suivi : le prix le plus bas parmi les stations ajoutées
dans Gladys, et le nom de cette station. Il faut au moins une station ajoutée.

## Scènes

### Baisse du prix d’un carburant

Se déclenche quand un prix baisse sur une station ajoutée dans Gladys, ou sur
l’appareil du moins cher. Filtres : l’appareil, les carburants et
l’**ampleur de la baisse** (1 à 9 øre, 10 à 24, 25 à 49, 50 à 99, 1 couronne
ou plus : cochez chaque ampleur voulue, par exemple les trois dernières pour
une baisse de 25 øre ou plus). Les actions disposent de la station, du
carburant, du nouveau prix, du précédent et de la baisse en øre. Le premier
prix vu est seulement retenu, et une station devenue la moins chère parce que
vous l’avez ajoutée n’est pas une baisse.

### Prix d’un carburant sous une valeur

Se déclenche une fois quand un prix passe de la valeur choisie ou plus à moins
(valeurs de 1,00 à 20,00 kr, tous les 0,50 kr), sur une station ou sur
l’appareil du moins cher. Pour tout autre seuil, une scène Gladys ordinaire
sur la fonctionnalité de prix convient aussi.

## Tableau de bord

### Widget Prix des carburants

Les prix d’une station, ou par défaut les moins chers des stations suivies,
une tuile par carburant (six au plus), avec la station de chaque prix le plus
bas (un réglage les masque) et la dernière mise à jour.

## Actions

**Tester la clé d’API** lit Fuelprices.dk tout de suite et indique combien de
stations se trouvent autour de la maison, combien sont suivies, et le prix le
plus bas. Elle passe au rouge avec la raison si la clé est refusée, si l’API
limite les requêtes ou est injoignable.

## Données et limites

- Source : l’[API Fuelprices.dk](https://fuelprices.dk/api/docs), gratuite
  sous une règle d’usage raisonnable : l’accès peut être limité ou coupé en cas
  d’usage anormal. Les prix sont ceux que publient les compagnies, relevés
  plusieurs fois par jour ; l’affichage de la station fait foi.
- Requêtes : une par mise à jour pour toutes les stations suivies, et une par
  jour (deux avec la recharge) pour les stations autour de la maison, plus une
  quand vous changez la configuration ou ouvrez Découverte.
- Après un échec : nouvel essai après 30 minutes, après une heure si l’API
  répond 429, après 6 heures si la clé est refusée (tout de suite quand vous
  enregistrez la configuration).
- Après un changement des carburants suivis, utilisez **Mettre à jour** sur
  les stations dans Découverte : un appareil ne reçoit que les prix des
  fonctionnalités qu’il possède. Une station qui n’a plus de prix garde sa
  dernière valeur (le widget le signale).
- Gladys n’a pas d’unité couronne danoise : l’unité des prix est dans leur nom.
- Rien n’est envoyé à Fuelprices.dk que la clé, la zone cherchée et les
  identifiants des stations suivies. Les derniers prix vus sont gardés dans le
  volume de données du conteneur, pour les déclencheurs.

## Dépannage

- **« Fuelprices.dk refuse la clé d’API »** : vérifiez la clé dans la
  configuration ; elle se renouvelle sur fuelprices.dk (connexion).
- **Aucune station dans Découverte** : placez votre maison dans Gladys,
  élargissez le rayon ou ne cochez aucune compagnie.
- **Une station n’a pas de prix pour un carburant** : ses produits de ce
  groupe n’ont pas de prix sur fuelprices.dk en ce moment, ou un nom de produit
  n’est pas reconnu : donnez-nous ce nom.
- Plus de détails dans les journaux avec `LOG_LEVEL=debug`.

## Crédits

- Prix : [Fuelprices.dk](https://fuelprices.dk).
- L’intégration Home Assistant
  [fuelprices_dk](https://www.home-assistant.io/integrations/fuelprices_dk/)
  et la bibliothèque
  [pybraendstofpriser](https://github.com/MTrab/pybraendstofpriser), de MTrab,
  ont montré le chemin vers l’API.

Sans lien avec Fuelprices.dk.
