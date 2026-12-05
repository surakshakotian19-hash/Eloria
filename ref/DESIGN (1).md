# ELORIA --- Design System & UI/UX Blueprint

> **Document:** `DESIGN.md`\
> **Brand:** ELORIA\
> **Category:** Diamond jewellery e-commerce\
> **Reference:** Uploaded AURELLE jewellery collection-page screenshot
> (736 × 1104 px)\
> **Purpose:** Primary visual and UX specification for future
> implementation\
> **Status:** Design specification only --- no development or code is
> included.

------------------------------------------------------------------------

## Evidence and specification conventions

This document separates what can be observed from what is proposed.

-   **\[VISIBLE\]** Directly observable in the supplied screenshot.
-   **\[INFERRED\]** A likely interaction or behaviour suggested by the
    visual design, but not verifiable from a static screenshot.
-   **\[ESTIMATE\]** An approximate value inferred from the screenshot's
    proportions and appearance.
-   **\[ELORIA RECOMMENDATION\]** A considered adaptation or improvement
    for Eloria. These are design decisions, not claims about the
    reference website.

The screenshot is 736 × 1104 px. It appears to be a scaled portrait
capture of a desktop-oriented collection page. Consequently, it does not
establish the original desktop viewport, responsive breakpoints, exact
CSS measurements, actual fonts, animation timings, accessibility
implementation, or functional behaviour. All numeric design tokens below
are starting specifications to validate during implementation.

# 1. Design philosophy and visual direction

## 1.1 Core direction

**Warm Editorial Fine Jewellery** --- a luxury-minimalist visual
language combining editorial campaign photography with an organised,
conversion-conscious jewellery catalogue.

Eloria should feel like a considered fine-jewellery boutique rather than
a generic marketplace. The design should communicate refinement, trust,
craftsmanship and timelessness without relying on excessive ornament,
metallic gradients or visual clutter.

## 1.2 Brand attributes

-   Elegant, calm and timeless
-   Premium but approachable
-   Editorial and image-led
-   Minimal, with intentional detail
-   Trustworthy and easy to shop
-   Contemporary rather than overly traditional

## 1.3 Design principles

1.  **Jewellery is the hero.** Product imagery must receive the
    strongest visual emphasis.
2.  **Quiet luxury over decoration.** Use whitespace, typography,
    photography and alignment to create quality.
3.  **Editorial storytelling meets practical commerce.** Campaign
    imagery can inspire, while filters, sorting, prices and product
    details remain easy to use.
4.  **Consistency creates trust.** Product cards, buttons, labels and
    spacing should behave consistently.
5.  **Clarity before animation.** Motion should guide attention, not
    delay shopping.
6.  **Mobile is a first-class experience.** The desktop sidebar and
    four-column grid must transform into a usable mobile catalogue.

## 1.4 Adaptation from AURELLE to ELORIA

Preserve: - Warm cream and beige surfaces - Editorial hero photography -
Serif-led display typography - Category image tiles - A catalogue with
filters and sorting - Generous product imagery - A secondary
collection-promotion banner - A warm, image-led newsletter/footer

Make distinctive for Eloria: - Use Eloria's own wordmark, brand voice
and photography. - Make diamond quality, materials, craftsmanship and
product details more prominent. - Use restrained champagne accents
rather than copying the reference's exact olive-brown and gold
treatment. - Add clear diamond specifications and certification
information where applicable and factually supported. - Create a
recognisable visual signature through image art direction, typography
and spacing---not copied artwork or layouts pixel-for-pixel.

# 2. Reference screenshot analysis

## 2.1 Overall visual identity

**\[VISIBLE\]** The page uses a warm neutral palette, lifestyle
jewellery photography, elegant serif display text, small uppercase
labels and a restrained olive-brown accent. The overall mood is soft,
natural, feminine and editorial.

**\[VISIBLE\]** Photography mixes close-up product shots with a model
wearing jewellery. Product images sit on pale stone, fabric or
skin-toned backgrounds.

**\[INFERRED\]** The intended experience is a boutique-style shopping
journey in which campaign storytelling leads into category browsing and
then product comparison.

**\[ELORIA RECOMMENDATION\]** Retain the warm natural light and tactile
backgrounds. Ensure diamonds remain visually legible: use controlled
highlights, accurate colour, sharp focus and enough contrast to show
stone shape and setting.

## 2.2 Page structure and hierarchy

The visible page follows this order:

1.  Narrow announcement/shipping strip.
2.  Main header with wordmark, primary navigation and utility icons.
3.  Wide hero image with left-aligned text and CTA.
4.  Horizontal row of five image-led category tiles.
5.  Main collection area with left filter sidebar and right product
    listing.
6.  Product grid with sort and view controls.
7.  Wide promotional collection banner.
8.  Newsletter and social footer over a photographic background.

The visual hierarchy is clear: campaign hero first, category shortcuts
second, catalogue third, promotional story fourth, newsletter last.

**\[ELORIA RECOMMENDATION\]** This collection-page structure can serve
as Eloria's primary shop landing page. The main homepage may use the
same design language but should introduce the brand and featured
collections before presenting a full catalogue.

# 3. Complete colour system

Exact source colours cannot be sampled reliably as original design
tokens from the screenshot because the supplied image may be compressed,
resized or colour-adjusted. The following are **proposed Eloria HEX
values**, not verified AURELLE values.

## 3.1 Core palette

  Token             HEX         Intended use
  ----------------- ----------- ----------------------------------
  `ivory-50`        `#FAF8F4`   Main page background
  `ivory-100`       `#F4F0E8`   Alternate section background
  `cream-200`       `#E9E0D3`   Soft panels and image surrounds
  `sand-300`        `#D7C8B5`   Dividers and muted surfaces
  `taupe-400`       `#B5A38E`   Secondary accents
  `champagne-500`   `#C4A878`   Restrained premium accent
  `olive-700`       `#514D38`   Primary CTA / announcement strip
  `brown-800`       `#40372F`   Main text
  `brown-600`       `#75685B`   Secondary text
  `white`           `#FFFFFF`   Cards and high-contrast surfaces

## 3.2 Semantic colours

  Token               HEX         Use
  ------------------- ----------- ------------------------------
  `text-primary`      `#40372F`   Headings and essential text
  `text-secondary`    `#75685B`   Supporting text
  `text-muted`        `#918578`   Metadata; verify contrast
  `surface-page`      `#FAF8F4`   Page canvas
  `surface-card`      `#FFFFFF`   Product cards
  `surface-soft`      `#F4F0E8`   Editorial panels
  `border-subtle`     `#E5DED3`   Dividers and card boundaries
  `accent-primary`    `#514D38`   Main CTA
  `accent-metallic`   `#C4A878`   Small decorative highlights
  `success`           `#496B55`   Confirmed success states
  `error`             `#A34F46`   Form and validation errors

## 3.3 Colour usage rules

-   Keep the overall interface light and warm.
-   Use dark brown rather than pure black for most text.
-   Reserve champagne gold for small accents, selected states and fine
    details.
-   Primary buttons should have strong text contrast.
-   Do not use pale beige text on cream backgrounds for important
    information.
-   Avoid using gold as the only indicator of selection or status.
-   Keep product photography colour-accurate; do not apply a strong
    beige filter to diamonds or metals.

Suggested visual distribution: approximately 60% light ivory/cream
surfaces, 25% white and soft neutral surfaces, 10% dark text and
controls, and 5% accent colours. This is a design guideline, not a
measured ratio from the reference.

# 4. Typography system

The screenshot visibly uses a refined serif for major headings and a
small, clean sans-serif for navigation, filters, metadata and product
information. The exact font families cannot be identified from the
screenshot.

## 4.1 Recommended Eloria font pairing

-   **Display/headings:** Cormorant Garamond
-   **Body/UI:** Manrope

Alternative pairing: - Playfair Display for display headings - Inter for
interface and body text

Use no more than two primary font families unless a carefully justified
brand detail requires another.

## 4.2 Type scale

All sizes are proposed starting values.

  Style                   Desktop estimate   Mobile estimate Weight / use
  --------------------- ------------------ ----------------- ---------------------------
  Hero heading                   48--64 px         34--42 px Serif, regular
  Page heading                   34--42 px         28--34 px Serif, regular
  Section heading                28--34 px         24--28 px Serif, regular
  Card/category title            18--22 px         16--20 px Serif or medium sans
  Body large                         16 px             16 px Sans, regular
  Body                           14--15 px         14--15 px Sans, regular
  Product name                       14 px             14 px Sans, medium
  Price                              14 px             14 px Sans, semibold
  Navigation                     12--14 px         13--15 px Sans, medium
  Eyebrow/label                   9--11 px         10--11 px Sans, semibold, uppercase
  Fine metadata                  11--12 px         11--12 px Sans, regular

## 4.3 Typography rules

-   Use serif typography for emotional, editorial statements---not every
    interface label.
-   Use sans-serif for navigation, filters, prices, forms and product
    specifications.
-   Eyebrow labels may use uppercase and modest letter spacing
    (estimated 0.12--0.16em).
-   Body line-height: approximately 1.45--1.65.
-   Heading line-height: approximately 1.0--1.15.
-   Avoid very thin text weights for small labels.
-   Maintain readable text sizes on mobile; do not shrink metadata
    excessively.

# 5. Spacing and layout system

The screenshot shows consistent alignment and generous separation
between major sections. Exact spacing is not recoverable, so use a
coherent spacing scale.

## 5.1 Spacing tokens

  Token          Value Typical use
  ------------ ------- -----------------------------------
  `space-1`       4 px Icon/text micro-gap
  `space-2`       8 px Compact control spacing
  `space-3`      12 px Card metadata spacing
  `space-4`      16 px Standard component gap
  `space-5`      20 px Product card spacing
  `space-6`      24 px Section internal spacing
  `space-8`      32 px Content group separation
  `space-10`     40 px Larger section spacing
  `space-12`     48 px Desktop section padding
  `space-16`     64 px Major editorial spacing
  `space-20`     80 px Large hero/section breathing room

## 5.2 Container and grid

-   Maximum content width: **1200--1320 px \[ESTIMATE / PROPOSED\]**.
-   Desktop side gutters: 32--56 px \[ESTIMATE\].
-   Tablet side gutters: 24--32 px.
-   Mobile side gutters: 16--20 px.
-   Use a consistent 12-column conceptual grid for desktop composition.
-   Product grid gap: 16--24 px desktop; 12--16 px mobile.
-   Align hero copy, category tiles, catalogue and footer content to a
    shared container edge wherever practical.

## 5.3 Catalogue layout

**\[VISIBLE\]** A narrow filter sidebar appears on the left, with the
collection heading, sorting controls and a four-column product grid on
the right.

**\[ELORIA RECOMMENDATION\]** - Desktop: sidebar approximately 220--260
px; product area takes remaining width. - Large desktop: 4 product
columns. - Tablet: 2--3 columns depending on available width. - Mobile:
2 columns, with filters opening in a full-height drawer or bottom
sheet. - Keep the product image ratio consistent within a collection.

# 6. Page structure and section specifications

## 6.1 Announcement bar

**\[VISIBLE\]** A slim, dark olive-brown strip sits at the very top. It
includes a shipping message and small directional controls.

Eloria specification: - Height: 28--34 px \[ESTIMATE\]. - Background:
`#514D38` or another dark neutral. - Text: ivory/white, 10--12 px. -
Message centred; optional previous/next controls only if announcements
rotate. - Keep the message concise and truthful, e.g. shipping or
service information. - Do not make the bar so tall that it competes with
the main header.

## 6.2 Main header

**\[VISIBLE\]** A light header contains a wordmark on the left, central
navigation and utility icons on the right.

Eloria specification: - Height: 64--76 px desktop \[ESTIMATE\]. -
Background: ivory or white. - Wordmark: custom ELORIA wordmark; refined
serif or bespoke lettering. - Primary navigation: Home, Shop,
Collections, About, Journal. - Utility actions: Search, Account,
Wishlist, Bag. - Use clear accessible names for icon-only actions. -
Active navigation state: thin underline or subtle darker text. - Sticky
behaviour is **\[INFERRED\]**, not confirmed by the screenshot. If
implemented, use a restrained sticky header and avoid layout jumps.

## 6.3 Hero section

**\[VISIBLE\]** A wide editorial photograph fills the hero. Text is
positioned on the left with a small eyebrow, large serif headline, short
description and dark rounded CTA. The model and jewellery occupy much of
the right side.

Eloria specification: - Desktop composition: wide image with text
aligned left; subject positioned right or in a visually balanced
third. - Suggested aspect ratio: 2.4:1 to 2.8:1 desktop \[ESTIMATE\]. -
Suggested minimum height: 360--480 px desktop \[ESTIMATE\]. - Copy
width: approximately 35--45% of hero. - Use a subtle local gradient only
if needed for text contrast. - CTA: dark olive/brown fill, ivory text,
pill or softly rounded rectangle. - Keep hero text short and
editorial. - Do not place essential copy over a busy area of the
photograph. - Mobile: use a dedicated portrait crop or stack image and
text; do not simply squeeze the desktop banner.

## 6.4 Category tiles

**\[VISIBLE\]** Five horizontally arranged image tiles represent Rings,
Necklaces, Earrings, Bracelets and Sets. Each tile has an image,
bottom-aligned label and circular arrow treatment.

Eloria specification: - Use consistent image ratios and tile heights. -
Suggested desktop ratio: 1.0:1 to 1.15:1 \[ESTIMATE\]. - Use softly
rounded corners: 8--12 px \[ESTIMATE\]. - Apply a subtle bottom gradient
only where needed to preserve text contrast. - Category label:
white/ivory, 14--17 px, serif or refined medium sans. - Arrow icon in a
small outlined circle. - Entire tile should be clickable with a clear
hover/focus state. - Mobile: horizontally scrollable category row or a
compact two-column grid. Preserve touch-friendly targets.

## 6.5 Collection heading and toolbar

**\[VISIBLE\]** A small uppercase collection eyebrow sits above a serif
heading. Sorting and grid/list view controls sit to the right.

Eloria specification: - Eyebrow: 9--11 px uppercase, letter-spaced. -
Heading: 30--38 px desktop, 25--30 px mobile. - Toolbar aligns
vertically with the heading or sits below it at narrow widths. - Sort
control must be labelled and keyboard accessible. - View toggles must
expose their selected state to assistive technology. - Avoid
overcrowding the toolbar on mobile.

## 6.6 Filter sidebar

**\[VISIBLE\]** The left filter column contains Clear All, collapsible
groups and checkboxes. Visible groups include Category, Price, Material,
Style and Stone. The screenshot displays item counts and a price slider.

Eloria specification: - Desktop sidebar width: 220--260 px
\[ESTIMATE\]. - Filter groups separated by subtle spacing or thin
dividers. - Group headings: 12--14 px, medium/semibold. - Option labels:
12--13 px; counts use muted text. - Price range control should expose
editable or announced values, not rely on colour alone. - Include active
filter chips and a clear-all action. - Keep filters stable while
scrolling only if it improves usability; sticky behaviour is
**\[INFERRED\]**. - For diamond jewellery, consider filters such as
category, price, metal, stone, occasion, style, size and availability.
Only show attributes supported by actual catalogue data.

## 6.7 Product grid

**\[VISIBLE\]** Four columns of product cards are visible. Each card
contains a square-ish product image, wishlist heart, product name,
price, star rating/review count and small swatches.

Eloria specification: - Desktop: 4 columns at wide widths; 3 columns at
intermediate widths. - Tablet: 2--3 columns. - Mobile: 2 columns where
legibility allows; consider 1 column for unusually detailed products or
accessibility needs. - Product image ratio: approximately 1:1
\[ESTIMATE\]. - Image background: consistent warm white, ivory, pale
stone or soft neutral. - Product images should fill the image frame
without distortion. - Wishlist button: small, high-contrast, accessible
hit area. - Product name and price must remain readable. - Ratings
should appear only when genuine review data exists. - Swatches should be
labelled by material/colour and show selected state clearly. - Avoid
unnecessary borders around every card; let whitespace and imagery define
the grid.

## 6.8 Promotional collection banner

**\[VISIBLE\]** A wide split banner near the bottom combines a lifestyle
photograph on the left with an editorial text panel on the right,
including a small eyebrow, serif title, supporting copy and CTA.

Eloria specification: - Desktop split: approximately 45--55% image and
55--45% text \[ESTIMATE\]. - Background: `#F4F0E8`. - Use one campaign
image and one clear message. - CTA should direct to a real collection. -
Mobile: stack image and text, maintaining intentional image crop and
comfortable padding.

## 6.9 Newsletter and footer

**\[VISIBLE\]** The footer begins with a dark, photographic background.
It contains a heading, short description, email field, subscribe button
and social links.

Eloria specification: - Use a darker warm photographic image or solid
deep-brown/olive panel. - Ensure all footer text has sufficient
contrast. - Newsletter field and button should be clearly separated and
usable on touch screens. - Include meaningful footer groups: Shop,
Customer Care, About Eloria, Policies and Social. - Include contact
information and required legal/policy links appropriate to the
business. - Provide success, error and loading feedback for newsletter
submission. - Do not use a background photograph that makes links
difficult to read.

# 7. Navigation and header behaviour

## 7.1 Desktop navigation

-   Keep top-level items limited and recognisable.
-   Use dropdown/mega-menu behaviour for Shop and Collections where
    useful.
-   Group categories logically: Rings, Necklaces, Earrings, Bracelets
    and Sets.
-   Mega-menu imagery is optional; if used, keep it restrained and
    consistent.
-   Dropdowns should open on click and support keyboard interaction.
    Hover may supplement but must not be the only method.
-   Close menus on Escape and when focus leaves the menu appropriately.

## 7.2 Utility actions

-   Search opens a clear search field or search panel.
-   Account opens sign-in/account access.
-   Wishlist shows saved products and an understandable empty state.
-   Bag opens cart or navigates to cart.
-   Show a cart item count only when relevant; do not use a decorative
    badge with unclear meaning.

## 7.3 Mobile navigation

-   Replace desktop links with a menu button and accessible drawer.
-   Keep search and bag easy to reach.
-   Drawer categories should be grouped and clearly labelled.
-   Avoid deeply nested navigation.
-   Lock background scrolling while a modal drawer is open, and restore
    it on close.
-   Provide visible close control and keyboard focus management.

# 8. Product card and product display system

## 8.1 Product card anatomy

1.  Product image frame.
2.  Wishlist action.
3.  Optional badge such as New or Best Seller.
4.  Product name.
5.  Price and, where relevant, comparison price.
6.  Genuine rating and review count, if available.
7.  Material/colour/variant swatches where relevant.

## 8.2 Product imagery

-   Use consistent crop, scale, lighting and background across a
    collection.
-   Maintain accurate metal tones and diamond appearance.
-   Provide alternate views: front, side, detail, worn/lifestyle and
    packaging where available.
-   Do not stretch images.
-   Avoid mixing very different image styles within one product grid.
-   Use a secondary image on hover only if it adds meaningful
    information.
-   On touch devices, do not make hover the only way to discover another
    image.

## 8.3 Product details for diamonds

Where applicable and verified, product pages should clearly explain: -
Metal type and purity - Diamond type (natural or lab-grown) - Carat
weight - Cut, colour and clarity - Certification details and issuing
authority - Ring size or available size options - Setting and
craftsmanship - Care instructions - Delivery, returns and warranty terms

Never invent certification, sourcing, quality or warranty claims. If a
specification does not apply or is unavailable, omit it or state its
status accurately.

# 9. Buttons, badges, icons and UI components

## 9.1 Buttons

Primary: - Fill: `#514D38` - Text: `#FFFFFF` or `#FAF8F4` - Height:
44--48 px \[ESTIMATE\] - Horizontal padding: 20--26 px \[ESTIMATE\] -
Radius: 20--28 px for pill style, or 6--10 px for a softer rectangular
style. - Font: Manrope, 12--14 px, medium/semibold. - Hover: slightly
darker fill; no dramatic scale.

Secondary: - Transparent or ivory fill. - Border: 1 px `#B5A38E` or
`#D7C8B5`. - Text: `#40372F`. - Same height as primary button.

Text link: - Minimal, with underline or small arrow. - Maintain visible
hover and focus states.

## 9.2 Badges

-   Use compact labels such as New, Best Seller or Limited.
-   Background: soft cream, muted olive or deep brown depending on
    meaning.
-   Do not overuse badges.
-   Badge text must remain readable and not obscure jewellery.

## 9.3 Icons

-   Use one consistent thin-line icon family.
-   Recommended visual weight: approximately 1.5--1.8 px stroke
    \[ESTIMATE\].
-   Typical size: 18--22 px.
-   Use recognisable icons for search, account, wishlist, bag, menu,
    arrows and filters.
-   Provide accessible labels for icon-only controls.
-   Do not mix filled, outlined and hand-drawn styles arbitrarily.

## 9.4 Borders and radii

-   Subtle divider: 1 px `#E5DED3`.
-   Product image radius: 6--10 px \[ESTIMATE\].
-   Category image radius: 8--12 px \[ESTIMATE\].
-   Input radius: 4--8 px.
-   Button radius: 6--10 px or pill, used consistently by component
    type.

# 10. Backgrounds, gradients, shadows and depth

**\[VISIBLE\]** The reference primarily uses flat warm-neutral surfaces
and photography. There is no clear evidence of glassmorphism, neon glow
or strong card shadows.

Eloria recommendations: - Prefer flat ivory/cream backgrounds. - Use
subtle borders over heavy shadows. - Use image overlays only to support
readable text. - If needed, use a very soft shadow such as
`0 4px 18px rgba(64, 55, 47, 0.06)` \[PROPOSED\]. - Avoid glassmorphism
for the core catalogue; it can reduce clarity and feel inconsistent with
the tactile editorial direction. - Avoid glowing buttons, strong
gradients and excessive drop shadows. - Depth should come from
photography, section contrast, whitespace and restrained layering.

# 11. Animation and interaction specifications

A static screenshot cannot verify any animation. The following are
**\[ELORIA RECOMMENDATIONS\]**, not observed reference behaviours.

  ------------------------------------------------------------------------
  Interaction           Proposed behaviour                Suggested timing
  --------------------- --------------------- ----------------------------
  Hero entrance         Gentle                                 500--750 ms
                        opacity/position      
                        reveal                

  Image reveal          Soft fade with small                   350--550 ms
                        vertical movement     

  Product hover         Secondary image                        200--300 ms
                        crossfade or subtle   
                        image scale           

  Button hover          Colour transition                      160--220 ms

  Wishlist              Immediate state                        150--220 ms
                        change with           
                        restrained feedback   

  Mega menu             Fade/short slide                       180--250 ms

  Cart drawer           Horizontal slide and                   250--350 ms
                        backdrop fade         

  Filter drawer         Slide from side or                     250--350 ms
                        bottom                

  Accordion             Smooth height/opacity                  180--250 ms
                        transition            
  ------------------------------------------------------------------------

## 11.1 Motion rules

-   Motion must not delay essential actions.
-   Keep easing natural and restrained.
-   Avoid large parallax movement and continuous decorative animation.
-   Do not animate every element on every scroll.
-   Respect `prefers-reduced-motion`.
-   Provide immediate feedback for cart, wishlist and filter actions.
-   Ensure animated content does not cause layout shifts.
-   Avoid auto-advancing carousels unless there is a clear user benefit;
    provide pause controls when auto-motion is used.

# 12. Responsive design rules and breakpoints

The screenshot does not show responsive states. The following are
**proposed breakpoints**, to be adjusted after testing.

  -----------------------------------------------------------------------
  Range                               Layout direction
  ----------------------------------- -----------------------------------
  1440 px and above                   Wide container, four product
                                      columns

  1024--1439 px                       Standard desktop, 3--4 columns

  768--1023 px                        Tablet, compact header, 2--3
                                      columns

  480--767 px                         Mobile, 2-column catalogue, compact
                                      controls

  Below 480 px                        Small mobile, 2 columns only if
                                      cards remain readable; otherwise 1
                                      column
  -----------------------------------------------------------------------

Use fluid sizing between breakpoints rather than relying on fixed
dimensions everywhere.

## 12.1 Desktop

-   Full navigation and utility icons.
-   Wide hero image with left-aligned copy.
-   Horizontal category tiles.
-   Filter sidebar beside product grid.
-   Four product columns where width permits.
-   Split promotional banner.

## 12.2 Tablet

-   Condense navigation or use a compact menu.
-   Reduce hero height and typography.
-   Allow category tiles to scroll horizontally.
-   Use a filter drawer or compact sidebar.
-   Reduce product grid to two or three columns.
-   Stack promotional banner if its text area becomes cramped.

## 12.3 Mobile

-   Compact announcement bar.
-   Header with menu, centred wordmark and essential utility icons.
-   Hero uses a portrait or mobile-specific crop; place copy in a
    readable area or below the image.
-   Category tiles scroll horizontally or use a two-column grid.
-   Filters open in a drawer or bottom sheet.
-   Sorting remains easy to access.
-   Product cards use consistent images and readable names/prices.
-   Use touch targets of at least 44 × 44 px wherever practical.
-   Footer sections collapse into accessible accordions if needed.
-   Avoid horizontal page overflow.

# 13. Image and asset guidelines

## 13.1 Art direction

Use imagery that feels natural, tactile and premium: - Diamond close-ups
with visible facets and accurate highlights. - Jewellery on warm stone,
ivory fabric, matte ceramic or neutral surfaces. - Lifestyle images with
natural skin tones and soft daylight. - Close-up crops that show scale,
finish and craftsmanship. - Occasional campaign imagery for emotional
storytelling.

## 13.2 Asset consistency

-   Use consistent lighting and colour temperature.
-   Maintain realistic metal colour.
-   Avoid overexposure that removes diamond detail.
-   Avoid excessive props or busy backgrounds.
-   Use high-resolution originals and responsive image sizes.
-   Provide meaningful alt text for informative images.
-   Decorative images should not repeat nearby text in alt descriptions.
-   Use modern image formats such as WebP or AVIF where supported, with
    suitable fallbacks.
-   Set image dimensions/aspect ratios to reduce layout shift.
-   Use lazy loading for below-the-fold imagery; prioritise the main
    hero image.

## 13.3 Suggested aspect ratios

  Asset                Suggested ratio
  -------------------- -----------------
  Desktop hero         2.4:1--2.8:1
  Mobile hero          4:5 or 3:4
  Category tile        1:1 or 4:5
  Product image        1:1
  Editorial banner     16:9 or 2:1
  Lifestyle campaign   4:5 or 3:4

These are proposed guidelines, not measurements of the original source
assets.

# 14. Component design specifications

Build a consistent component library around the following visual and
behavioural contracts.

  -----------------------------------------------------------------------
  Component                           Required design characteristics
  ----------------------------------- -----------------------------------
  AnnouncementBar                     Slim, dark neutral, centred concise
                                      message

  SiteHeader                          Wordmark, navigation, utility
                                      actions

  DesktopMegaMenu                     Grouped categories, keyboard
                                      accessible

  MobileNavDrawer                     Clear hierarchy, close control,
                                      focus management

  SearchPanel                         Prominent search input, suggestions
                                      and empty state

  HeroBanner                          Editorial image, short copy, one
                                      primary CTA

  CategoryTile                        Image, label, arrow, full-tile
                                      interaction

  CollectionToolbar                   Heading, result count if available,
                                      sort and view controls

  FilterSidebar                       Grouped filters, counts, clear-all,
                                      active states

  FilterDrawer                        Mobile filter experience with
                                      apply/reset actions

  ProductGrid                         Responsive consistent grid

  ProductCard                         Image, wishlist, name, price,
                                      variants, optional rating

  ProductGallery                      Main image, thumbnails, zoom and
                                      accessible controls

  ProductDetails                      Title, price, specifications,
                                      variants and CTA

  PromoBanner                         Split editorial image and text

  NewsletterForm                      Labelled email input, submit and
                                      feedback states

  SiteFooter                          Grouped navigation, contact, policy
                                      and social links

  CartDrawer                          Line items, quantity controls,
                                      subtotal and checkout path

  WishlistState                       Saved item feedback and empty state

  Toast/Feedback                      Clear success/error feedback
                                      without blocking the page
  -----------------------------------------------------------------------

Every component should have default, hover, focus-visible, active,
disabled, loading and error states where applicable.

# 15. Accessibility and usability guidelines

-   Use semantic page landmarks and a logical heading hierarchy.
-   Ensure full keyboard navigation.
-   Show visible focus indicators; never remove outlines without a clear
    replacement.
-   Provide accessible names for icon-only buttons.
-   Associate form fields with persistent labels.
-   Announce validation and cart/wishlist updates to assistive
    technology.
-   Do not rely on colour alone to communicate selected, error or
    success states.
-   Verify text and control contrast against WCAG 2.2 AA requirements.
-   Provide useful alt text for meaningful product and editorial images.
-   Ensure menus, dialogs, drawers and accordions work with keyboard and
    screen readers.
-   Respect reduced-motion preferences.
-   Keep touch targets comfortably sized.
-   Ensure price, product specifications and purchase actions are easy
    to locate.
-   Make filter selections and sorting state understandable.
-   Preserve focus when dialogs/drawers open and restore it when they
    close.
-   Avoid automatically moving focus unexpectedly.

# 16. Frontend implementation recommendations

This section describes design-system implementation expectations, not
website code.

## 16.1 Design tokens

Maintain a single source of truth for: - Colour tokens - Typography
families and scale - Spacing scale - Container widths - Breakpoints -
Border radii - Borders and shadows - Motion durations and easing -
Layering/z-index conventions

Avoid one-off values when an existing token can be reused.

## 16.2 Component architecture

Organise the interface into reusable components that correspond to the
component specifications in Section 14. Keep presentation, product data
and interaction state logically separated.

Product data should be structured consistently so product cards,
filters, product detail pages, search and cart use the same source of
product information.

## 16.3 Commerce behaviour

The design must account for: - Search and product discovery - Category
navigation - Filtering and sorting - Product variants and sizes -
Wishlist - Cart and quantity updates - Delivery and returns
information - Checkout entry point - Form validation and user feedback -
Empty, loading and error states

Do not design only the ideal populated state. Include empty search
results, no matching filters, unavailable variants, empty cart, failed
form submission and loading states.

## 16.4 Performance

-   Optimise image sizes and responsive delivery.
-   Avoid loading every product image at full resolution immediately.
-   Prioritise above-the-fold content.
-   Minimise layout shift by reserving image dimensions.
-   Keep animations lightweight.
-   Avoid excessive third-party scripts.
-   Test performance on mid-range mobile devices and slower connections.

## 16.5 Design fidelity

-   Match the design tokens consistently across pages.
-   Compare implementation against reference crops and the Eloria design
    specification.
-   Test real product content, not only placeholder content.
-   Validate desktop, tablet and mobile layouts.
-   Review long product names, different price lengths and missing
    optional data.

# 17. Design quality checklist

## Brand and visual identity

-   [ ] Eloria feels like a coherent fine-jewellery brand.
-   [ ] Warm editorial direction is consistent.
-   [ ] Photography is premium and colour-accurate.
-   [ ] Typography hierarchy is consistent.
-   [ ] Accent colours are restrained.

## Layout

-   [ ] Announcement bar and header align correctly.
-   [ ] Hero message is readable over its image.
-   [ ] Category tiles are consistent.
-   [ ] Catalogue filters are easy to understand.
-   [ ] Product grid has consistent spacing and image ratios.
-   [ ] Promotional banner and footer feel connected to the brand.

## Shopping experience

-   [ ] Search is easy to find.
-   [ ] Categories are understandable.
-   [ ] Filters and sorting are usable.
-   [ ] Product names and prices are readable.
-   [ ] Product information supports confident decisions.
-   [ ] Wishlist and cart provide clear feedback.
-   [ ] Empty and error states are designed.

## Responsive experience

-   [ ] No horizontal overflow.
-   [ ] Navigation works on touch screens.
-   [ ] Filters work on mobile.
-   [ ] Product cards remain legible.
-   [ ] Hero imagery uses suitable mobile crops.
-   [ ] Footer is easy to navigate.

## Accessibility and performance

-   [ ] Keyboard navigation works.
-   [ ] Focus states are visible.
-   [ ] Contrast is sufficient.
-   [ ] Images have appropriate alternative text.
-   [ ] Reduced-motion preference is respected.
-   [ ] Images are optimised.
-   [ ] Layout shift is controlled.
-   [ ] Mobile performance is acceptable.

# 18. Implementation priorities

Use this sequence when the design is eventually translated into a
working store.

## Priority 1 --- Establish the visual foundation

1.  Confirm Eloria wordmark and brand identity.
2.  Finalise the colour and typography tokens.
3.  Establish container, spacing and responsive rules.
4.  Define button, input, icon and card styles.
5.  Confirm photography art direction.

## Priority 2 --- Build the core shopping experience

1.  Header and navigation.
2.  Hero and category discovery.
3.  Collection heading and toolbar.
4.  Filters and sorting.
5.  Product grid and product cards.
6.  Product detail and gallery.
7.  Cart and wishlist.

## Priority 3 --- Complete brand storytelling

1.  Editorial promotional banner.
2.  Brand story.
3.  Trust and service information.
4.  Newsletter.
5.  Footer and supporting content.

## Priority 4 --- Polish and validate

1.  Add restrained motion and interaction feedback.
2.  Test all responsive breakpoints.
3.  Check accessibility and keyboard operation.
4.  Optimise images and loading performance.
5.  Validate empty, loading, error and success states.
6.  Compare the final experience with this document and refine
    inconsistencies.

------------------------------------------------------------------------

# Final design direction

**ELORIA --- Warm Editorial Fine Jewellery**

Eloria's design should combine the reference's warm, image-led editorial
character with a clearer diamond-jewellery shopping experience. The
interface should feel calm and premium: ivory surfaces, deep brown
typography, restrained champagne accents, elegant serif headlines, clean
sans-serif controls, carefully art-directed jewellery photography and a
structured product catalogue.

The reference's most useful ideas are its campaign-led hero, category
shortcuts, left-side catalogue filters, four-column product
presentation, split promotional banner and photographic newsletter
footer. These should be treated as design inspiration, not copied as a
fixed template.

The final result should be recognisably Eloria: timeless, refined, easy
to shop and centred on the beauty and details of diamond jewellery.

**Specification note:** Values marked as estimates or recommendations
are proposed starting points. Validate them against actual assets,
content, device testing, accessibility checks and the final brand
identity before treating them as fixed design tokens.
