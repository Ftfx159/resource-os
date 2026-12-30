'use strict';
// Menus, titles and buttons in other languages. A line without a translation stays in English.
const LANGS = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português (Brasil)', hi: 'हिन्दी' };
const LINES = `
Home|Inicio|Accueil|Start|Início|होम
Debloat Windows|Limpiar Windows de extras|Alléger Windows|Windows entrümpeln|Remover extras do Windows|Windows हल्का करें
Memory|Memoria|Mémoire|Arbeitsspeicher|Memória|मेमोरी
Store|Tienda|Boutique|Store|Loja|स्टोर
Your PC|Tu PC|Votre PC|Ihr PC|Seu PC|आपका पीसी
PC details|Detalles del PC|Détails du PC|PC-Details|Detalhes do PC|पीसी की जानकारी
Live view|En directo|En direct|Live-Ansicht|Ao vivo|लाइव दृश्य
PC check-up|Revisión del PC|Bilan du PC|PC-Check|Check-up do PC|पीसी की जाँच
Before and after|Antes y después|Avant et après|Vorher und nachher|Antes e depois|पहले और बाद
Battery|Batería|Batterie|Akku|Bateria|बैटरी
Drivers|Controladores|Pilotes|Treiber|Drivers|ड्राइवर
Internet and Wi-Fi|Internet y Wi-Fi|Internet et Wi-Fi|Internet und WLAN|Internet e Wi-Fi|इंटरनेट और वाई-फ़ाई
Tidy up|Ordenar|Ranger|Aufräumen|Organizar|सफ़ाई
Clean up|Limpiar|Nettoyer|Bereinigen|Limpar|साफ़ करें
Large files|Archivos grandes|Gros fichiers|Große Dateien|Arquivos grandes|बड़ी फ़ाइलें
Large and duplicate files|Archivos grandes y duplicados|Gros fichiers et doublons|Große und doppelte Dateien|Arquivos grandes e duplicados|बड़ी और दोहरी फ़ाइलें
Update apps|Actualizar programas|Mettre à jour|Apps aktualisieren|Atualizar apps|ऐप अपडेट करें
Startup|Arranque|Démarrage|Autostart|Inicialização|स्टार्टअप
Installed apps|Programas instalados|Applis installées|Installierte Apps|Apps instalados|इंस्टॉल किए ऐप
Windows apps|Apps de Windows|Applis Windows|Windows-Apps|Apps do Windows|Windows ऐप
Disk space|Espacio en disco|Espace disque|Speicherplatz|Espaço em disco|डिस्क की जगह
Stay safe|Seguridad|Sécurité|Sicherheit|Segurança|सुरक्षा
Ads and privacy|Anuncios y privacidad|Pubs et vie privée|Werbung, Datenschutz|Anúncios e privacidade|विज्ञापन और निजता
Quiet watch|Vigilancia discreta|Veille discrète|Stille Wache|Vigia discreto|शांत निगरानी
What changed|Qué ha cambiado|Ce qui a changé|Was sich geändert hat|O que mudou|क्या बदला
Check a file|Comprobar un archivo|Vérifier un fichier|Datei prüfen|Verificar um arquivo|फ़ाइल जाँचें
Camera and mic|Cámara y micrófono|Caméra et micro|Kamera und Mikrofon|Câmera e microfone|कैमरा और माइक
Camera, microphone and location|Cámara, micrófono y ubicación|Caméra, micro et position|Kamera, Mikrofon und Standort|Câmera, microfone e localização|कैमरा, माइक और लोकेशन
Internet use|Uso de internet|Usage d’Internet|Internetnutzung|Uso da internet|इंटरनेट का उपयोग
More|Más|Plus|Mehr|Mais|और
Game mode|Modo juego|Mode jeu|Spielmodus|Modo jogo|गेम मोड
Move to a new PC|Pasar a otro PC|Changer de PC|Auf neuen PC umziehen|Mudar de PC|नए पीसी पर जाएँ
Windows 11 check|Prueba de Windows 11|Test Windows 11|Windows-11-Check|Teste do Windows 11|Windows 11 जाँच
Undo timeline|Historial y deshacer|Historique|Verlauf|Histórico|बदलाव वापस लें
About and updates|Acerca de|À propos|Info und Updates|Sobre e atualizações|परिचय और अपडेट
Find a tool|Buscar|Rechercher|Suchen|Buscar|टूल खोजें
What would you like to do?|¿Qué quieres hacer?|Que voulez-vous faire ?|Was möchten Sie tun?|O que você quer fazer?|आप क्या करना चाहते हैं?
Review and clean|Revisar y limpiar|Voir et nettoyer|Prüfen und bereinigen|Rever e limpar|देखें और साफ़ करें
Check this PC|Revisar este PC|Vérifier ce PC|Diesen PC prüfen|Verificar este PC|यह पीसी जाँचें
Free up memory|Liberar memoria|Libérer la mémoire|Speicher freigeben|Liberar memória|मेमोरी खाली करें
Clear standby|Vaciar la espera|Vider la réserve|Standby leeren|Limpar a espera|स्टैंडबाय खाली करें
In use|En uso|Utilisée|In Verwendung|Em uso|उपयोग में
Available|Disponible|Disponible|Verfügbar|Disponível|उपलब्ध
Memory in use|Memoria en uso|Mémoire utilisée|Belegter Speicher|Memória em uso|उपयोग में मेमोरी
Start with Windows|Se abren con Windows|Démarrent avec Windows|Starten mit Windows|Abrem com o Windows|Windows के साथ खुलते हैं
Running for|Encendido desde hace|Allumé depuis|Läuft seit|Ligado há|कब से चालू
About this PC|Sobre este PC|À propos de ce PC|Über diesen PC|Sobre este PC|इस पीसी के बारे में
Processor|Procesador|Processeur|Prozessor|Processador|प्रोसेसर
Summary|Resumen|Résumé|Übersicht|Resumo|सारांश
Motherboard|Placa base|Carte mère|Hauptplatine|Placa-mãe|मदरबोर्ड
Motherboard and BIOS|Placa base y BIOS|Carte mère et BIOS|Hauptplatine und BIOS|Placa-mãe e BIOS|मदरबोर्ड और BIOS
Graphics|Gráficos|Graphismes|Grafik|Gráficos|ग्राफ़िक्स
Drives|Unidades|Disques|Laufwerke|Unidades|ड्राइव
Screens|Pantallas|Écrans|Bildschirme|Telas|स्क्रीन
Download|Descarga|Téléchargement|Download|Download|डाउनलोड
Upload|Subida|Envoi|Upload|Upload|अपलोड
Start the test|Empezar la prueba|Lancer le test|Test starten|Iniciar o teste|टेस्ट शुरू करें
Test again|Repetir la prueba|Refaire le test|Erneut testen|Testar de novo|फिर से टेस्ट करें
Your connection|Tu conexión|Votre connexion|Ihre Verbindung|Sua conexão|आपका कनेक्शन
Measure now|Medir ahora|Mesurer|Jetzt messen|Medir agora|अभी मापें
Measure again|Medir otra vez|Mesurer à nouveau|Erneut messen|Medir de novo|फिर से मापें
Start over|Empezar de nuevo|Recommencer|Neu beginnen|Recomeçar|फिर से शुरू करें
Weekly report|Informe semanal|Rapport hebdomadaire|Wochenbericht|Relatório semanal|साप्ताहिक रिपोर्ट
Weekly PC report|Informe semanal del PC|Rapport hebdomadaire du PC|Wöchentlicher PC-Bericht|Relatório semanal do PC|साप्ताहिक पीसी रिपोर्ट
Small desktop widget|Widget de escritorio|Petit widget|Kleines Desktop-Widget|Widget na área de trabalho|छोटा डेस्कटॉप विजेट
Look|Ver|Voir|Ansehen|Ver|देखें
Colours|Colores|Couleurs|Farben|Cores|रंग
Light|Claro|Clair|Hell|Claro|हल्का
Dark|Oscuro|Sombre|Dunkel|Escuro|गहरा
Same as Windows|Igual que Windows|Comme Windows|Wie Windows|Igual ao Windows|Windows जैसा
Language|Idioma|Langue|Sprache|Idioma|भाषा
Switch to the dark look|Cambiar a oscuro|Passer au sombre|Zu Dunkel wechseln|Mudar para escuro|गहरे रंग में बदलें
Switch to the light look|Cambiar a claro|Passer au clair|Zu Hell wechseln|Mudar para claro|हल्के रंग में बदलें
Open|Abrir|Ouvrir|Öffnen|Abrir|खोलें
Look again|Mirar otra vez|Actualiser|Erneut prüfen|Ver de novo|फिर से देखें
Save report|Guardar informe|Enregistrer|Bericht speichern|Salvar relatório|रिपोर्ट सहेजें
Save as a file|Guardar archivo|Enregistrer|Als Datei speichern|Salvar arquivo|फ़ाइल में सहेजें
Copy|Copiar|Copier|Kopieren|Copiar|कॉपी करें
Copied|Copiado|Copié|Kopiert|Copiado|कॉपी हो गया
Switch off|Desactivar|Désactiver|Ausschalten|Desligar|बंद करें
Switch on|Activar|Activer|Einschalten|Ligar|चालू करें
Switch all off|Desactivar todo|Tout désactiver|Alle ausschalten|Desligar tudo|सब बंद करें
On|Activado|Activé|Ein|Ligado|चालू
Off|Desactivado|Désactivé|Aus|Desligado|बंद
Uninstall|Desinstalar|Désinstaller|Deinstallieren|Desinstalar|अनइंस्टॉल करें
Remove|Quitar|Supprimer|Entfernen|Remover|हटाएँ
Update|Actualizar|Mettre à jour|Aktualisieren|Atualizar|अपडेट करें
Undo|Deshacer|Annuler|Rückgängig|Desfazer|वापस लें
Undone|Deshecho|Annulé|Rückgängig gemacht|Desfeito|वापस लिया गया
Stop|Parar|Arrêter|Anhalten|Parar|रोकें
Pause|Pausar|Pause|Anhalten|Pausar|रोकें
Cancel|Cancelar|Annuler|Abbrechen|Cancelar|रद्द करें
OK|Aceptar|OK|OK|OK|ठीक है
Show|Mostrar|Afficher|Zeigen|Mostrar|दिखाएँ
Back to Home|Volver al inicio|Retour à l’accueil|Zurück zum Start|Voltar ao início|होम पर वापस
Choose a file|Elegir un archivo|Choisir un fichier|Datei wählen|Escolher um arquivo|फ़ाइल चुनें
Open a list|Abrir una lista|Ouvrir une liste|Liste öffnen|Abrir uma lista|सूची खोलें
Nothing chosen|Nada elegido|Rien de choisi|Nichts gewählt|Nada escolhido|कुछ नहीं चुना
End game mode|Terminar el modo juego|Quitter le mode jeu|Spielmodus beenden|Encerrar o modo jogo|गेम मोड बंद करें
Checking|Comprobando|Vérification|Wird geprüft|Verificando|जाँच हो रही है
Working|Trabajando|En cours|Läuft|Trabalhando|काम हो रहा है`.trim().split('\n').map((l) => l.split('|'));
let spoken = 'en', words = new Map();
const T = (s) => words.get(s) ?? s;
async function speakIn(id) { spoken = LANGS[id] ? id : 'en'; const n = Object.keys(LANGS).indexOf(spoken); words = new Map(n > 0 ? LINES.map((l) => [l[0], l[n]]) : []); document.documentElement.lang = spoken; }
