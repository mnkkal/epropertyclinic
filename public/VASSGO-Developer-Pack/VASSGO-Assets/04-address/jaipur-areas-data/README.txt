VASSGO - Jaipur areas and PIN codes (Address step)
==================================================
FILES
1. vassgo-jaipur-areas.csv / .json (764 areas)
   The ONLY area names users can pick. Columns: area, pins, pin_source, aliases, zone, top20_order.
   pin_source: where the PIN came from (India Post, VASSGO list, Housing.com, Village directory, Houssed, ghar.tv, Wikipedia) or "none - user types PIN".
   top20_order 1-20 = Top 20 sheet order (first 5 = buttons on the page).
   aliases = other spellings users type. Search must match them too.
2. jaipur-pin-to-areas.csv (88 PINs)
   Every allowed PIN (Jaipur district incl. old Jaipur Rural). A PIN is "in Jaipur" only if it is here.
   Column "areas" = what to show when the user types this PIN.
3. india-post-jaipur-district-all.csv
   India Post post-office lists (2020 + 2024) with lat/lng. For checking only.

CASES
A. 1 area, 1 PIN: pick area -> PIN fills.
B. 1 area, 2+ PINs (Tonk Road 302015/302018): PIN stays empty, only those PINs accepted.
C. 1 PIN, 2+ areas (302017): typing the PIN shows "302017 has more than one area. Pick yours:" + 5 buttons + More (all areas).
D. Area with no PIN (pin_source "none"): user types PIN, any Jaipur PIN accepted.
E. Same name in two places (Gopalpura 302018 city vs 303006 village): both are separate rows with their own PINs.
F. PIN not in file 2: "This PIN is not in Jaipur. VASSGO is only in Jaipur for now."
G. Name not in file 1: "Please choose your area from Jaipur".
H. Location outside Jaipur / failed / >10 s: "Couldn't get your location. Please type your area."
I. Change area -> PIN removed and refilled (A) or left empty (B, D).
J. Edit PIN -> area removed; at 6 digits go to A/C/F.
K. No internet / Google down: search and PIN checks use these files, still work.
Adding an area later = add a row. No code change.
