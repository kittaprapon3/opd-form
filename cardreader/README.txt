OPD card reader (Windows) - for the PC/kiosk that has a smart card reader

1. Plug in the ID card reader (USB).
2. Double-click start-card-reader.bat  (keep the black window open / minimized)
   - To start automatically every time Windows logs in: double-click install-autostart.bat
   - To remove auto start: uninstall-autostart.bat
3. Open the patient page in Chrome or Edge:
   https://kittaprapon3.github.io/opd-form/
   Click the "card" button once. If the browser asks to allow access to devices
   on this computer / local network, click Allow.
4. After that, just insert a card - the form fills in automatically.

The program only answers the OPD page, listens on 127.0.0.1 (this computer only),
and does not save or send card data anywhere.
