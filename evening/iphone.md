# Evening kanji on iPhone

## Start with one tap

Open the updated study app on your iPhone. Check **Stats** for your usual progress, then copy a full link from **More → Evening shortcuts**. The GitHub repository URL opens the code.

| Link ending | What opens |
| --- | --- |
| `#night` | A quick prompt with familiar material |
| `#pause` | The night prompt, marked as a visit from a social app |
| `#mystery` | A short mystery with Japanese clues |
| `#discover` | Five discovery questions |
| `#journal` | Your travel journal and collected cases |

In **Shortcuts → +**, add **URL**, paste the `#night` link, then add **Open URLs**. Run it once. If practice was underway, it stays parked for you to resume. Check your progress again. Local cards require the same site (scheme, host and port), browser and profile. A separate web app may have different storage.

For a one-tap routine, choose **Details → Add to Home Screen** in the shortcut editor. Put the icon where you usually tap to scroll. You can stop here.

## Offer a choice on opening a social app

1. In **Shortcuts → Automation → + → App**, choose your social apps. Exclude the browser. Select **Is Opened → Run Immediately → Next → New Blank Automation**. Older versions may show **Ask Before Running** instead. Turn that off.
2. **Format Date** using **Current Date** and custom format `HHmm`. Pass the result to **Number**. Add two **If** blocks, both using that number. Run **Stop This Shortcut** if it’s below `2030` or above `2259`. This leaves 20:30–22:59 local time.
3. Add **Choose from Menu** asking “One quick kanji?” Under **One kanji**, add **URL** with the copied `#pause` link, then **Open URLs**. Under **Continue**, add **Stop This Shortcut**. Save.

Test both choices with your phone unlocked. The social app opens first. Shortcuts can offer the menu each time you switch to it. The web page cannot intercept or block apps. To change the hours, update the automation and the app separately.

### Optional daily limit

For one invitation per evening, insert these actions between the time checks and the menu.

1. **Format Date** using **Current Date** and `yyyy-MM-dd`. Save the result as variable `Today`.
2. **Get File from Folder** for `kanji-evening.txt` in a local folder. Turn off **Error If Not Found**. If the file has a value, **Get Text from Input**. If the text equals `Today`, **Stop This Shortcut**. Close both **If** blocks.
3. Add **Text** containing the `Today` variable. **Save File** to the same folder and filename, with **Ask Where to Save** off and **Overwrite If File Exists** on. This records only the date. Choosing **Continue** counts too.

## Optional evening Home Screen

Put the shortcut on a page without social apps. In **Settings → Focus → + → Custom**, create **Kanji Evening**. Choose that page under **Customize Screens** and **Add Schedule → Time** for 20:30–23:00 daily. Review notification settings and avoid overlapping another Focus. The automation leaves Focus running.

To stop prompts, disable or delete the automation in **Shortcuts → Automation**. Disable the Focus schedule separately.

Apple guides · [Home Screen](https://support.apple.com/guide/shortcuts/apd735880972/ios) · [App triggers](https://support.apple.com/guide/shortcuts/setting-triggers-apde31e9638b/ios) · [Menus](https://support.apple.com/guide/shortcuts/apdd7bf369da/ios) · [Automation settings](https://support.apple.com/guide/shortcuts/enable-or-disable-a-personal-automation-apd602971e63/ios) · [Focus](https://support.apple.com/guide/iphone/iphd6288a67f/ios)
