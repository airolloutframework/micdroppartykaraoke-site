---
slug: privacy
layout: trust
accent: violet
title: Privacy Policy | MicDrop Party Karaoke
description: The MicDrop Party Karaoke privacy policy: what stays on your device, YouTube, search, Party Rooms, purchases, the optional account and how to delete it.
h1: Privacy Policy
subtitle: Effective Date: December 31, 2026 • App: MicDrop Party Karaoke (iOS, iPadOS, Android &amp; web)
crumb: Privacy
teaser: What we collect (very little) and why.
updated: 2026-12-31
---
## 1. Overview & Data Minimization

**MicDrop Party Karaoke** works without an account. You can sing, host and join parties without giving us your name or email. There is one optional account, just an email address, for people who want to keep Pro Host with them (section 10). We do not sell, rent, or trade personal information.

## 2. Information Stored on Your Device

Your favorite songs, saved Songbooks, Up Next list, sung-songs history (with singer names), Showdown scores, custom Roulette wedges, and app preferences are stored locally on your device. We do not receive this data. If you have your phone's own backup turned on (such as iCloud or Google), it may include app data.

**To clear it:**

- **Favorites:** tap the heart on a song again.
- **Songbooks:** in **Browse**, tap **♥ My songs**, then **Songbooks**, then the X next to one.
- **History:** in **Browse**, tap **♥ My songs**, then **Tonight**, then **Clear history**.
- **Up Next:** swipe a song left.
- **Everything at once:** uninstall the app.

**To export it (Pro Host only):** tap the gear (top right), then **Advanced**, then **Export backup**. The backup holds your favorites and saved Songbooks only, and it goes where you choose to share it. Restoring a backup is also part of Pro Host.

**In the browser version** (micdroppartykaraoke.com/play), the same information is stored in your browser on that computer or phone, and the page saves its own files there so it opens faster. We do not receive it. You don't need an account, and there are no analytics and no advertising cookies from us on that page. If you sign in, the page remembers that in your browser until you sign out. To clear it, delete the site data for micdroppartykaraoke.com in your browser's settings.

## 3. YouTube API Services & Third-Party Content

The app uses **YouTube API Services** and the official YouTube IFrame Player to search for and play karaoke videos. By using search and playback you agree to be bound by the [YouTube Terms of Service](https://www.youtube.com/t/terms) and the [Google Privacy Policy](https://policies.google.com/privacy). YouTube and Google may use cookies or similar technologies and collect information about your use of embedded videos, as described in their policies. MicDrop Party Karaoke does not download, store, or cache YouTube audio or video streams. The page that holds the YouTube player is served from micdroppartykaraoke.com by our web host, Netlify, which receives your IP address to deliver it.

**In-app search:** when the built-in songbook has few or no matches for what you type, the app sends those words to our search server, which runs on Cloudflare and asks YouTube on the app's behalf. The app also sends a song's title and artist when it needs to find a video, for example when you tap **Swap Video** or **Guide vocals**. To stay within YouTube's daily limits, the search words and the list of matching videos are kept in a shared cache for up to 30 days. The same applies to searches on the Party Room join page. The app does not send a name, account, or device identifier with a search. Cloudflare receives your IP address to deliver the request, and our server uses it only to count new searches per internet connection per minute (people on the same Wi-Fi share that limit). We do not save IP addresses or keep logs of searches. Cloudflare's own handling of this data is described in the [Cloudflare Privacy Policy](https://www.cloudflare.com/privacypolicy/).

**Guide videos:** the how-to videos in the app's **Help** tab, and on our website's guides page, load from **Microsoft Azure** storage, not from YouTube. When you open one, Microsoft receives your IP address and basic technical details, such as your device or browser type, to deliver it. We do not add your name, an account, or a device identifier. See the [Microsoft Privacy Statement](https://privacy.microsoft.com/privacystatement).

## 4. Party Rooms

A host can open a **Party Room** with a temporary four-letter code. Guests join in their phone's browser, on the join page at micdroppartykaraoke.com/join, without installing anything. No account is needed.

**What is shared in a room:** the nickname each guest types, the songs they request (title, artist and YouTube video ID), Showdown votes, Roulette votes, emoji reactions, a random session ID, and a public key the device makes for that room so messages can be checked as genuine. After a song, guests can give the singer 1 to 5 stars. In **Chaos mode**, guests can also send praises and taunts (each plays a short sound on the host's device). Star votes are anonymous: the host's screen shows only the average and how many votes came in, never who voted what. A random "seat" ID lets the host apply each guest's praise and taunt allowance even if their phone reconnects; it is not an account or a device identifier.

**Roulette votes:** when the wheel picks a song, guests can tap **Love it** or **Spin again**. Votes travel through the room like the other messages, with the guest's random session ID and no name, so the host's phone can count each guest once. Everyone's screen shows only the totals, never who voted what. The host's phone keeps the votes only until that pick is over, then forgets them. They are not saved or stored by us.

The host's phone sends everyone in the room the Up Next list (singer nicknames and song titles) and the room's Chaos status (meter, score and golden-mic moments).

**How it travels:** these messages are relayed live through our service provider, Supabase, in its Canada (Central) region. We do not store them in a database and keep no room history; when the room ends, the relay stops. Supabase receives each device's IP address to make the connection, as described in the [Supabase Privacy Policy](https://supabase.com/privacy).

**What stays on devices:** songs that guests request are added to the host's Up Next and saved on the host's device, like any song the host adds. Praises, taunts, star votes and Roulette votes are not saved after the room ends. The join page keeps your nickname, a random seat ID and, for up to 8 hours, the party you are in, so a reload brings you straight back. The saved party is removed when you leave or the party ends. Clear your browser's site data to remove the rest. The join page itself is served by our web host, Netlify, which receives your IP address to deliver the page.

The host can remove a guest or lock a room at any time. The host can also mute taunts or turn Chaos mode off at any time. Sounds play only on the host's device.

### Sing Long Distance (Beta)

**Sing Long Distance**, at micdroppartykaraoke.com/remote, lets up to eight friends in different homes sing together in their browsers. It is not in the phone app. No account is needed to join.

**Your voice:** when it is your turn to sing, your browser asks to use your microphone. Your voice goes live, encrypted, straight from your browser to the browsers of the other people in your party. It does not pass through our servers, and we **never record, store or hear it**. The microphone is on only for the sound check and your own song, and turns off when your turn ends. The page does not record, but we can't stop someone in your party from recording what they hear, so sing with people you know.

**IP addresses:** to connect directly, the browsers in a party tell each other their network addresses. This means **the other people in your party may be able to see your IP address**, which can show roughly where you are and which internet company you use. To help the browsers find each other, public connection servers run by **Cloudflare** and **Google** receive your IP address. They don't receive your voice.

**What the party shares:** the nicknames people type, the song list, whose turn it is, the position in the song, star votes, emoji reactions, whether each person is connected and can use a microphone, and random IDs and keys that prove messages are genuine. These travel live through **Supabase**, as in a Party Room, and we do not store them. The host's browser counts the star votes. The screen shows only the average, but a vote is not technically anonymous inside the party.

**The 4-digit code:** typing a code sends your nickname to the party using that code, and the host chooses whether to let you in. Someone else who enters the same code could see that nickname. They can't see the party's private invite.

**What stays in your browser:** your nickname, your microphone and sound settings, and random keys that bring you back to your place after a reload. The host's browser also keeps the party itself, including nicknames and songs, so it can return for up to 8 hours. Ending the party removes the saved party. Clear your browser's site data to remove the rest.

**Other services:** the videos and the song search work as described in section 3. When you start a party, the page asks **RevenueCat** whether you have Pro Host, as described in section 5. The page is served by **Netlify**, which receives your IP address to deliver it and to tell the page the time, so everyone's videos stay in step.

## 5. Purchases

**In the phone app:** the optional one-time **Pro Host** upgrade is processed by the Apple App Store or Google Play, with **RevenueCat** used to check whether Pro Host is unlocked. The app contacts RevenueCat when it opens, even if you have not bought anything. RevenueCat receives a random ID it creates for the app, your purchase history for this app, your IP address (which it uses to work out your country), and basic app and device details, as described in the [RevenueCat Privacy Policy](https://www.revenuecat.com/privacy). We never receive or store your payment card or billing details.

**In a browser:** Pro Host is sold on our own checkout. **Stripe** takes the payment and **RevenueCat** runs the checkout and remembers that you own Pro Host. You type your card details into Stripe's form, so your full card number never reaches us. Stripe also uses your country or postal code to work out sales tax, and collects device details to stop fraud, as described in the [Stripe Privacy Policy](https://stripe.com/privacy). RevenueCat receives your account ID, or a random purchase number if you aren’t signed in, and your email address. We can see your email address, what you bought, when, the amount and tax, and basic payment details such as the card type and last four digits. We keep these records as long as tax and accounting law asks for them. The checkout loads only when you open it. Pro Host is on sale in browsers in the United States only for now, so when you look at it, our website works out your country from your IP address to see if it’s on sale there. We don’t store the answer.

## 6. Device Permissions

- **Microphone:** The phone app never asks for it. In a browser, two features use it, and your browser asks you first: the **AI Judges** game and **Sing Long Distance**. In the **AI Judges** game, the page listens only while you sing, and works out loudness, clear notes and energy on your own device, right there in the page. Your voice is **never recorded, saved or sent** to us or anyone else, and no AI service hears it. The microphone switches off when the song ends, when you leave the page, and when you close the game. The judges’ comments are recordings we made in advance with computer voices. In **Sing Long Distance**, your voice is sent live to the other people in your party and is never recorded by us (see section 4). You can take the permission back at any time in your browser’s settings.
- **Camera:** Not used. MicDrop Party Karaoke does not ask for camera access. Guests scan a Party Room QR code with their phone's own camera app, which opens the join page.
- **Network access:** Used to play YouTube videos and guide videos, search karaoke tracks, check Pro Host, and run Party Rooms and Sing Long Distance.

## 7. Children's Privacy

MicDrop Party Karaoke does not knowingly collect personal information from children under 13. Singer nicknames are saved only on the host's device; in a Party Room or Sing Long Distance party, guest nicknames are also relayed live to the others there, as described above, and are not stored by us.

## 8. Launch Email List (Website)

If you join the launch list on micdroppartykaraoke.com, we collect your email address, and only when you submit the signup form or tell an AI assistant connected to our site to add you and agree to it. We send you one welcome email. We use your email address only to send launch news for MicDrop Party Karaoke. It is stored with our email provider, **MailerLite**, as described in the [MailerLite Privacy Policy](https://www.mailerlite.com/legal/privacy-policy). You can unsubscribe using the link in any email we send, or write to [support@micdroppartykaraoke.com](mailto:support@micdroppartykaraoke.com?subject=MicDrop%20Party%20Karaoke%20Launch%20List) and we will remove you.

**AI assistants:** our site offers a public connection that AI assistants can use to look up songs, build a set list and read our party guides. We do not log what is asked through it.

## 9. Website Analytics

On the **micdroppartykaraoke.com marketing pages only**, we use **Google Analytics 4** and **Microsoft Clarity** to learn which pages help people and where the site is confusing. They are **not** used in the MicDrop Party Karaoke app, on the Party Room join page (micdroppartykaraoke.com/join), on /play, on /remote, or in the video player page the app uses.

**What they collect:** the pages you visit and how you got here, your device type, browser and screen size, your approximate location (country and city, worked out from your IP address; Google Analytics does not log or store IP addresses), and how you interact with the page, such as clicks, scrolling and taps on the signup form or app store buttons. Microsoft Clarity also records session replays of how a page was used; it masks text you type and sensitive content, so your email address is never captured. They set first-party cookies (such as `_ga`, `_clck` and `_clsk`) to recognize repeat visits. We do not send your name or email address to either service.

**Your choice:**

- **EU/EEA, UK, Switzerland and Canada:** we ask first. Nothing loads and nothing is stored until you tap **Accept**. If you tap **Decline**, nothing loads.
- **Everywhere else:** analytics are on by default. You can turn them off any time with the **Analytics choices** link at the bottom of every page.
- **Global Privacy Control or Do Not Track:** if your browser sends either signal, we treat it as an opt-out everywhere and never load analytics.

Your choice is saved in your browser (local storage) so we don't ask again; clear your browser's site data to reset it. Turning analytics off also deletes the analytics cookies on this site.

**Settings:** Google Signals and ad personalization are turned off, and Google Analytics keeps data for **14 months**. We do not show ads, and we never sell or share this data for advertising. Google and Microsoft process it as our service providers, as described in the [Google Privacy Policy](https://policies.google.com/privacy) and the [Microsoft Privacy Statement](https://privacy.microsoft.com/privacystatement).

## 10. Your Optional Account

You never need an account to sing or to buy Pro Host. You make one only if you want Pro Host back in another browser. There is no password: you type your email address and we send a 6-digit code.

**If you buy Pro Host in a browser without signing in:** we ask for your email address before you pay. Our website then stores a random purchase number and a scrambled version of that address (a one-way hash, not the address itself), kept by our website host, **Netlify**, so you can find your purchase again later. This happens when you continue to the payment step, even if you don’t finish paying. The number is also saved in your browser.

**What we keep:** your email address, a random account ID, when the account was made and last used, and technical details of each sign-in, such as the IP address and browser type. We use them only to sign you in, keep Pro Host linked to you, prevent abuse and answer you if you write to us. Signing in does not add you to our email list.

**Who handles it:** accounts are stored by **Supabase** in its Canada (Central) region ([Supabase Privacy Policy](https://supabase.com/privacy)). The code is emailed by **Resend** ([Resend Privacy Policy](https://resend.com/legal/privacy-policy)). Your songs, Songbooks, scores and parties are never added to your account.

**Sign out or delete it:** tap the gear (top right). **Sign out** and **Delete account** are under **Account**. Deleting removes your email address, account ID, sign-in records and the scrambled address for good. See [Delete your account](/delete-account), which also explains what to do if you can't sign in.

## 11. Contact Us

Questions about this policy? Email [support@micdroppartykaraoke.com](mailto:support@micdroppartykaraoke.com?subject=MicDrop%20Party%20Karaoke%20Privacy).
