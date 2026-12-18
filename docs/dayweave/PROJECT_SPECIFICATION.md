# DayWeaver — project specification

> **Approved changes from the original spec (Dec 17, 2026):**
> - Hosting: a private page inside the Dismeigh site (`/dayweave/`) instead of a separate repo and subdomain.
> - Backend: Cloudflare (D1, Pages Functions, later R2) instead of Supabase. Separate tables (`dw_*`), separate sign-in and cookie; nothing shared with the dashboard.
> - Privacy: server-protected data for the two members, with Surprise Mode and private notes end-to-end encrypted (Phase 4).
> - Front end: plain JavaScript and CSS like the rest of the site, instead of React/TypeScript/Vite/Tailwind, because the site has no build step. Same design tokens and component approach.

The original specification follows unchanged.

---

DAYWEAVE — MASTER APPLICATION DEVELOPMENT SPECIFICATION

1. Project introduction

I want to develop a complete, private couples’ lifestyle and household management application called DayWeaver, developed under Denizen Technologies.

DayWeaver is intended exclusively for me and my girlfriend. It will serve as a centralized application where we can organize our work schedules, meals, household responsibilities, personal plans, vacations, pets, vehicles, relationship memories and time together.

The application should feel like a premium, professionally developed lifestyle platform rather than a generic productivity application, shared calendar or website template.

All modules should work together as part of one interconnected ecosystem.

Project information

* Application name: DayWeaver
* Developer: Denizen Technologies
* Primary tagline: Your days, connected.
* Secondary tagline: Two lives, woven together.
* Production URL: https://dayweave.denizen-dismeigh.com
* Application type: Progressive Web App (PWA)
* Primary audience: Me and my girlfriend
* Maximum household members: Two
* Access: Private and invite-only
* Default visual theme: Modern Slate
* Target additional operating cost: $0 per month
* Source control: Independent private GitHub repository named DayWeaver

⸻

2. Hosting and infrastructure

DayWeaver will be hosted as a subdomain of my existing Dismeigh website.

However, DayWeaver must be developed as a completely independent application.

It must not:

* Modify or interfere with the existing Dismeigh website.
* Share its authentication system with Dismeigh.
* Share its database with Dismeigh.
* Share browser authentication sessions or application storage with Dismeigh.
* Require changes to the existing portfolio’s functionality.
* Appear in the public Dismeigh navigation.
* Expose private household information publicly.

Proposed technology stack

Use the following technologies unless there is a compelling technical reason to recommend an alternative:

* React
* TypeScript
* Vite
* Tailwind CSS
* Motion for animations
* Lucide icons
* Supabase PostgreSQL database
* Supabase Authentication
* Supabase Realtime
* Supabase Storage
* Supabase Edge Functions or an appropriate server-side alternative
* Cloudflare Pages
* IndexedDB for offline data
* Service workers
* Web Push notifications
* GitHub for version control

Use current stable, mutually compatible versions of dependencies.

Verify current free-tier limits and compatibility before implementing the final infrastructure. Do not introduce paid services without my approval.

⸻

3. Branding and visual identity

Official design: Modern Slate

Use the attached Modern Slate design concept as the primary visual reference.

The application should have a sophisticated, premium, modern aesthetic with subtle lifestyle and relationship elements.

Avoid overly romantic, childish, excessively colorful or corporate-looking interfaces.

Official color palette

* Charcoal Navy: #0F1B2D
* Soft Steel Blue: #5F7FA6
* Cool Mist: #C9D6E8
* Stone White: #F4F6FA
* Muted Lavender: #B8A5D9

Supporting colors

* Elevated dark surfaces: #233249
* Secondary dark surfaces: #344560
* Accessible success, warning, error and informational colors.

Implement a centralized design token system rather than hardcoding colors throughout individual components.

Ensure text and interactive elements maintain accessible contrast in every theme.

Logo

Create an interwoven ribbon heart logo representing two individual lives connected together.

The logo should:

* Feel modern and premium.
* Use subtle steel blue and lavender gradients.
* Work in both light and dark modes.
* Remain recognizable at small sizes.
* Have monochromatic alternatives.
* Support SVG and transparent image formats.
* Have dedicated PWA icon variations.

Typography

* Headings: Plus Jakarta Sans.
* Body text and application controls: Inter.
* Clear visual hierarchy.
* Comfortable reading sizes.
* Responsive typography.

Visual requirements

* Premium frosted-glass interface elements.
* Subtle glassmorphism without compromising readability.
* Soft blue and lavender gradients.
* Layered backgrounds.
* Rounded cards, approximately 16–24 pixels where appropriate.
* Subtle borders and shadows.
* Elegant outline icons.
* Modern floating navigation.
* Smooth page transitions.
* Micro-animations.
* Animated task completion states.
* Attractive loading skeletons.
* Illustrated empty states.
* Spacious but efficient layouts.
* Scenic backgrounds inspired by misty mountains, peaceful skies and soft evening landscapes.
* Optional backgrounds that change depending on the time of day.
* Optional personal photographs.
* No unnecessary visual clutter.

The interface should look like an actual premium mobile application, not a website squeezed onto a phone screen.

Optional themes

In addition to Modern Slate, include:

Woven Home

* Deep Slate: #2F3F46
* Muted Ocean Teal: #4F8E8B
* Soft Sage: #A8BBA3
* Warm Cream: #F7F3E8
* Dusty Rose: #C98B91

Soft Evening

* Midnight Plum: #3A1438
* Muted Mauve: #7A5167
* Rose Beige: #C8A197
* Soft Blush: #F3D6D5
* Warm Ivory: #F9F4EC

Also support:

* Custom user-created themes.
* Optional seasonal and holiday themes.
* Light mode.
* Dark mode.
* Automatic system appearance.
* Optional anniversary and birthday celebration animations.

Both users must be able to choose their own themes independently.

Changing the theme must never change either user’s chosen work schedule color.

⸻

4. Application navigation

Use a modern floating bottom navigation bar on mobile devices.

The five primary destinations should be:

1. Home
2. Calendar
3. Create (+)
4. Lists
5. Us

Home

Contains:

* Daily Weave dashboard.
* Notifications.
* Universal search.
* Favorites.
* Quick actions.
* Daily overview.

Calendar

Contains:

* Work schedules.
* Appointments.
* Personal and shared events.
* Shared availability.
* Weekly planning.
* Calendar filters.
* Schedule importing.

Create (+)

The central quick-create button should open a menu allowing users to quickly create:

* Work shifts.
* Calendar events.
* Meals.
* Recipes.
* Grocery items.
* Chores.
* Notes.
* Date nights.
* Memories.
* Countdown events.
* Wishlist items.
* Bucket list items.
* Inventory items.
* Pet-care tasks.
* Vehicle maintenance records.
* Trips.

Lists

Contains:

* Meal planning.
* Recipes.
* Grocery lists.
* Shopping mode.
* Chores.
* Shared routines.
* Pantry inventory.
* Household inventory.
* Shared and private notes.

Us

Contains:

* Relationship center.
* Date night planning.
* Shared memories.
* Photo albums.
* Wishlists.
* Bucket lists.
* Shared countdowns.
* Surprise Mode.
* Pets.
* Garage.
* Travel.
* Settings.

Desktop and tablet layouts should adapt to larger displays with an appropriately designed sidebar or expanded navigation.

Allow users to pin frequently accessed pages and customize quick-access shortcuts.

⸻

5. Authentication and household accounts

DayWeaver must be private and restricted to two authorized users.

Each person will have their own account.

Authentication requirements

* Email and password authentication.
* Secure login.
* Password reset.
* Optional two-factor authentication.
* Persistent authenticated sessions.
* Session management.
* Secure logout.
* Account recovery.
* Invite-only account creation.
* No public registration.
* No public profiles.
* Server-enforced household membership restrictions.

The maximum household membership must be two users.

Invitations should be single-use, expire after a configurable period and be validated securely on the server.

Individual profiles

Each person should be able to customize:

* Display name.
* Profile picture.
* Personal accent color.
* Work schedule color.
* Application theme.
* Light or dark mode.
* Dashboard layout.
* Background.
* Notification preferences.
* Accessibility preferences.
* Privacy settings.

Support preset colors, a custom color picker and HEX color input.

Shared household settings

Include:

* Household name.
* Optional couple’s photograph.
* Anniversary date.
* Household time zone.
* Shared automation preferences.
* Shared application settings.
* Authorized data export.

Do not hardcode our names, photos, anniversary, schedules, vehicles, pets or other personal information.

These must be configured through onboarding or settings.

⸻

6. Home dashboard — Daily Weave

The home dashboard should provide a personalized overview of the selected day.

Dashboard components

* Time-based greeting.
* Current date.
* Date selector.
* Individual work schedules.
* Shared availability.
* Breakfast plans.
* Lunch plans.
* Dinner plans.
* Upcoming appointments.
* Upcoming events.
* Grocery list summary.
* Outstanding chores.
* Household routines.
* Pet-care responsibilities.
* Upcoming date nights.
* Anniversary countdown.
* Upcoming vacation countdowns.
* Vehicle maintenance reminders.
* Inventory reminders.
* Recent shared activity.
* Favorite pages.
* Notifications.
* Running Late quick action.
* Availability status.
* Weave Assist.

Dashboard customization

Each user must be able to independently:

* Rearrange dashboard cards.
* Enable or disable modules.
* Resize supported cards.
* Pin favorite features.
* Change backgrounds.
* Select personal themes.
* Customize quick actions.
* Disable decorative animations.

Dashboard preferences must not affect the other person’s layout.

Allow users to view previous and upcoming dates directly from the dashboard.

Provide appropriate loading, empty and error states for all cards.

⸻

7. Calendar and work schedules

This is one of the most important modules.

Critical requirement

There must be absolutely no recurring work shifts.

Every work shift must belong to a specific date.

Support manual entry, bulk entry and screenshot importing, but do not create repeating work schedule rules.

Work schedule fields

* Assigned person.
* Date.
* Start time.
* End time.
* Optional workplace.
* Optional notes.
* Shift status.
* Creation and modification timestamps.

Support statuses such as:

* Scheduled.
* Completed.
* Cancelled.
* Day off.
* PTO.
* Sick day.
* Vacation.

Support overnight shifts, multiple shifts on the same day and individually entered days off.

Correctly handle time zones, daylight saving changes and shifts that cross midnight.

Work schedule colors

Both users must be able to select their own colors.

Do not permanently assign blue to one person and pink or lavender to the other.

Each person’s selected color should automatically appear in:

* Calendar events representing their work shifts.
* Dashboard work schedule cards.
* Weekly calendar views.
* Shared availability views.
* Profile indicators where appropriate.

Use labels or icons in addition to colors for accessibility.

Bulk schedule entry

Allow users to enter multiple dated shifts for an entire week or month through a streamlined interface.

Support editing and deleting individual entries.

Bulk entry must not create recurring schedules.

Schedule screenshot importing

Allow a user to:

1. Upload a screenshot of their work schedule.
2. Extract dates and work shift times using OCR or another suitable recognition method.
3. Review the extracted shifts.
4. Correct incorrect dates or times.
5. Identify uncertain results and possible duplicates.
6. Confirm the import.
7. Save each shift individually.
8. Notify their partner if enabled.

Nothing should be saved automatically before confirmation.

Prefer local or free OCR solutions. Evaluate Tesseract.js or another suitable approach before committing to an implementation.

Avoid retaining uploaded schedule screenshots unnecessarily.

Manual entry must remain available if recognition fails.

Calendar views

Provide:

* Daily view.
* Weekly view.
* Monthly view.
* Agenda view.
* Today shortcut.
* Date navigation.
* Category filters.
* Individual schedule filters.

Calendar categories should include:

* Work.
* Personal events.
* Shared events.
* Appointments.
* Meals.
* Household responsibilities.
* Pet care.
* Vehicle maintenance.
* Vacations.
* Date nights.
* Anniversaries.
* Birthdays.
* Custom events.

Regular events and household responsibilities may support recurrence. Work shifts must not.

Calendar privacy

Support shared and private calendar events.

Private events can optionally block availability without exposing their titles, descriptions, locations or other private details.

External calendar integration

Provide optional Apple Calendar and Google Calendar integration where technically practical.

Consider ICS import and export as an initial solution.

External integration must not be required to use DayWeaver.

Imported work shifts must remain individual dated entries.

⸻

8. Shared availability — Our Time

DayWeaver should calculate potential shared availability using:

* Confirmed work schedules.
* Confirmed days off.
* Calendar appointments.
* Shared events.
* Private busy-time blocks.
* Manually selected availability status.
* Optional travel and preparation buffers.

Display potential available time together on the dashboard and calendar.

Never assume a missing work schedule means someone has the day off.

Unconfirmed dates must be marked as unknown availability.

Manual availability status

Support:

* Available.
* Working.
* Busy.
* Resting.
* Do not disturb.
* Custom status.

Allow an optional status expiration time.

Do not implement background GPS tracking or mandatory location sharing.

Smart suggestions

When both users have confirmed free time, DayWeaver can suggest:

* Date nights.
* Saved activities.
* Bucket list experiences.
* Shared meals.
* Relaxing together.
* Other saved plans.

Suggestions must not become confirmed calendar events without approval.

⸻

9. Running Late

Add a quick-access Running Late feature.

A user should be able to notify their partner with:

* Estimated delay.
* Estimated arrival time.
* Optional message.
* Optional status expiration.

Provide quick selections such as:

* 5 minutes.
* 10 minutes.
* 15 minutes.
* 30 minutes.
* 60 minutes.
* Custom duration.

Allow the sender to update or cancel the alert.

Deliver a push notification when permission has been granted and provide an in-app notification.

This feature must not require GPS tracking.

⸻

10. Meal planning — Our Table

Meal planning is another primary feature of DayWeaver.

Every calendar date must support:

* Breakfast.
* Lunch.
* Dinner.

Allow shared meals and individually planned meals.

Meal planning views

Provide:

* Daily meal planner.
* Weekly meal planner.
* Monthly meal overview.
* Meal history.
* Favorite meals.
* Upcoming meals.

Meal entry information

* Meal name.
* Date.
* Meal category.
* Assigned participants.
* Optional cooking time.
* Optional assigned cook.
* Recipe.
* Ingredients.
* Serving size.
* Preparation time.
* Optional photo.
* Notes.
* Meal completion status.

Support:

* Homemade meals.
* Quick meals.
* Leftovers.
* Takeout.
* Dining out.
* Custom meals.
* Unplanned meals.

Allow meals to be moved, copied to another date, edited and deleted.

Recipe library

Create a shared recipe library supporting:

* Recipe name.
* Description.
* Ingredients.
* Ingredient quantities and units.
* Instructions.
* Serving size.
* Preparation time.
* Cooking time.
* Cuisine.
* Meal categories.
* Optional dietary tags.
* Optional source URL.
* Photos.
* Favorites.
* Notes.

Allow searching, filtering, editing and adding recipes directly to the meal planner.

Meal voting

Allow both users to:

* Suggest meals.
* Vote on proposed meals.
* View each other’s votes.
* Create a weekly shortlist.
* Confirm meals for specific dates.

Votes should not automatically create final meal plans without confirmation.

Meal randomizer

Include a feature titled:

What should we eat?

Allow DayWeaver to suggest meals from saved recipes and favorites.

Filters should include:

* Breakfast, lunch or dinner.
* Available ingredients.
* Preparation time.
* Favorite meals.
* Recently eaten meals.
* Cooking preferences.

Allow users to reroll suggestions or add the selected meal to the planner.

Leftover tracking

Allow users to record:

* Remaining servings.
* Storage location.
* Date prepared.
* Optional use-by date.
* Notes.

Leftovers should be available as a meal planning option.

⸻

11. Grocery lists

Create real-time synchronized shared grocery lists.

Allow multiple named lists when necessary.

Grocery item fields

* Item name.
* Quantity.
* Unit.
* Category.
* Priority.
* Optional store.
* Notes.
* Assigned person.
* Completion status.
* Purchase status.
* Item source, such as manual entry or recipe.

Grocery categories

Include customizable categories such as:

* Produce.
* Meat and seafood.
* Dairy.
* Frozen foods.
* Bakery.
* Pantry.
* Beverages.
* Household supplies.
* Pet supplies.
* Personal care.
* Other.

Meal planner integration

When a planned meal has a recipe:

1. Identify required ingredients.
2. Compare requirements with pantry inventory.
3. Identify missing quantities.
4. Generate or suggest grocery entries.
5. Combine compatible duplicate ingredients.
6. Preserve manually entered grocery items.
7. Update relevant suggestions when meals change.

Do not combine incompatible units without reliable conversion.

Distinguish between manually added items and automatically generated requirements.

Changing or removing a meal must not accidentally delete groceries that are still needed for another meal.

Shopping mode

Include a simplified shopping interface featuring:

* Large touch-friendly checkboxes.
* Category grouping.
* Shopping progress.
* Remaining item count.
* Optional hiding of completed items.
* Real-time updates between devices.
* Offline support.
* Quick item addition.
* Undo completion.
* Completion history.

After shopping, optionally offer to update pantry and household inventory.

Do not include prices, shopping budgets or spending totals.

⸻

12. Pantry and household inventory

Create a shared inventory management system.

Storage locations

Allow customizable locations such as:

* Pantry.
* Refrigerator.
* Freezer.
* Bathroom.
* Cleaning supplies.
* Pet supplies.
* Household storage.

Inventory item fields

* Item name.
* Quantity.
* Unit.
* Storage location.
* Expiration date.
* Minimum stock level.
* Optional category.
* Optional notes.
* Last updated date.

Inventory functionality

* Add, edit and remove items.
* Search and filter.
* Low-stock alerts.
* Expiration reminders.
* Recipe ingredient matching.
* Grocery list integration.
* Inventory adjustment history.
* Optional automatic grocery suggestions.

When groceries are marked as purchased, offer to update inventory.

When a meal is marked as prepared, offer to deduct ingredients from inventory.

Avoid automatically making inaccurate inventory deductions.

Allow users to review and correct changes.

Do not include inventory valuations, prices or financial tracking.

⸻

13. Chores and responsibilities

Create a shared household task management system.

Task fields

* Task title.
* Description.
* Category.
* Assigned person.
* Due date.
* Optional due time.
* Priority.
* Subtasks.
* Completion status.
* Reminder preferences.
* Recurrence settings.
* Completion history.

Assignment options

* User one.
* User two.
* Either person.
* Both users.

Task functionality

* One-time chores.
* Recurring chores.
* Rotating assignments.
* Custom task categories.
* Subtask checklists.
* Overdue indicators.
* Upcoming tasks.
* Completion history.
* Shared real-time synchronization.
* Optional reminders.
* Undo completion.
* Restore deleted tasks.

Support daily, weekly, monthly and custom recurring household tasks.

These recurrence options must never be applied to work schedules.

Avoid creating competitive household scores or ranking partners against each other.

⸻

14. Shared routines

Allow users to create personal or shared routines consisting of multiple tasks.

Examples include:

* Morning routines.
* Evening routines.
* Cleaning routines.
* Pet-care routines.
* Weekend routines.
* Preparing for work.
* Preparing for trips.

Each routine should support:

* Name.
* Description.
* Ordered checklist.
* Assignment.
* Optional recurring schedule.
* Reminder time.
* Completion progress.
* Completion history.

Routine tasks should integrate with household responsibilities without unnecessarily duplicating them.

⸻

15. Shared and private notes

Create a lightweight notes application.

Support:

* Note titles.
* Text content.
* Checklists.
* Categories.
* Note colors.
* Pinned notes.
* Favorites.
* Search.
* Archiving.
* Editing.
* Deletion and restoration.

Visibility options

Shared: Both users can access and edit.

Private: Only the creator can access.

Surprise: Only the creator can access until intentionally revealed.

Private notes must be protected by backend authorization, not merely hidden in the interface.

Do not implement a dedicated Home Handoff feature.

⸻

16. Relationship center — Our Story

Create a dedicated relationship-focused section.

The relationship center should be elegant, personal and warm without excessive heart icons or overly romantic visual styling.

Include:

* Relationship duration.
* Anniversary date.
* Anniversary countdown.
* Date nights.
* Date idea library.
* Relationship timeline.
* Shared memories.
* Photo albums.
* Bucket lists.
* Wishlists.
* Shared countdowns.
* Surprise Mode.

Anniversary features

* Configurable relationship start date.
* Relationship duration.
* Upcoming anniversary.
* Optional reminders.
* Celebration animations.
* Related memories.

Do not hardcode our anniversary date.

⸻

17. Date night planning

Allow users to save, suggest and plan activities together.

Date idea fields

* Activity title.
* Description.
* Optional location.
* Optional website.
* Category.
* Favorite status.
* Optional photo.
* Notes.

Categories

* Restaurants.
* Outdoor activities.
* At-home activities.
* Movies and entertainment activities.
* Day trips.
* Special occasions.
* Custom activities.

Allow users to randomly select from saved date ideas.

Suggest dates based on confirmed shared availability.

Once confirmed, date plans should appear in the shared calendar and dashboard.

Do not include date budgeting or financial planning.

Individual movie-related date ideas are allowed, but do not build a dedicated entertainment watchlist.

⸻

18. Relationship timeline and memories

Allow users to create shared memories and relationship milestones.

Memory fields

* Title.
* Date.
* Description.
* Photos.
* Optional location.
* Category.
* Associated event or trip.
* Favorite status.

Provide:

* Chronological timeline.
* Photo-focused layouts.
* Year and month filtering.
* Search.
* Favorites.
* Optional anniversary memory resurfacing.
* Optional on-this-day memories.

Shared photo albums

Allow users to:

* Create albums.
* Upload photos.
* Add captions.
* Reorder photos.
* Select album covers.
* Organize photos.
* Download authorized photos.
* Remove photos.

Implement image compression, thumbnails, upload limits and private storage.

Preserve image quality while managing storage usage.

Strip unnecessary image metadata, including GPS metadata where appropriate.

Do not build a general-purpose document storage system.

⸻

19. Relationship bucket list

Create a shared list of experiences and goals.

Support:

* Title.
* Description.
* Category.
* Optional location.
* Optional target date.
* Priority.
* Completion status.
* Completion date.
* Photos and memories associated with completed experiences.

Allow completed bucket list items to become relationship timeline entries.

Do not include financial goals or savings targets.

⸻

20. Wishlists

Support shared and private wishlists.

Allow users to save:

* Gift ideas.
* Desired items.
* Household items.
* Future purchase ideas.
* Product links.
* Photos.
* Notes.
* Priority.
* Acquired status.

Private gift ideas should be compatible with Surprise Mode.

Do not include prices, purchase budgets, savings targets or payment functionality.

⸻

21. Shared countdowns

Allow users to create countdowns for:

* Anniversaries.
* Birthdays.
* Vacations.
* Date nights.
* Holidays.
* Special occasions.
* Custom events.

Each countdown should support:

* Title.
* Date and optional time.
* Optional image.
* Category.
* Reminder settings.
* Dashboard visibility.
* Optional annual recurrence.

Display countdowns in days, hours or other appropriate units.

Allow users to pin favorite countdowns.

⸻

22. Surprise Mode

Create a genuinely private area where either person can plan surprises.

Support:

* Surprise gifts.
* Surprise dates.
* Birthday plans.
* Anniversary plans.
* Private notes.
* Private checklists.
* Private wishlists.
* Optional reveal dates.
* Manual reveal.

Surprise Mode content must never leak to the other user through:

* Dashboard cards.
* Calendar event details.
* Search results.
* Notifications.
* Activity history.
* Weekly digests.
* Weekly recaps.
* Shared data exports.
* Realtime subscriptions.
* Storage URLs.
* Offline caches.

Private events may optionally expose only a generic busy-time block.

Automatic reveals must be explicitly enabled by the creator.

The default behavior must be manual reveal.

⸻

23. Pet management

Create a module for managing our pets.

Allow multiple pet profiles.

Pet profile fields

* Name.
* Photo.
* Species.
* Breed.
* Birthday or adoption date.
* Optional weight records.
* Care notes.

Pet-care features

* Feeding schedules.
* Water reminders.
* Litter box cleaning.
* Grooming schedules.
* Veterinary appointments.
* Vaccination reminders.
* Medication reminders.
* Pet supply inventory.
* Care history.
* Shared pet-care responsibilities.
* Recurring pet-care tasks.

Pet-care tasks should integrate with the household task system and dashboard.

Completing a pet-care task must synchronize across both accounts.

Low pet supply levels should optionally generate grocery list suggestions.

Do not provide automated veterinary diagnoses or medication dosing recommendations.

⸻

24. Garage and vehicle management

Create a Garage section supporting multiple vehicles.

Vehicle profile fields

* Year.
* Make.
* Model.
* Trim.
* Nickname.
* Optional photo.
* Assigned owner.
* Current mileage.
* Notes.

Vehicle functionality

* Oil change reminders.
* Maintenance schedules.
* Mileage-based maintenance.
* Date-based maintenance.
* Repair history.
* Modification history.
* Service notes.
* Maintenance checklists.
* Inspection expiration dates.
* Registration renewal dates.
* Insurance renewal reminders.
* Upcoming service reminders.

Allow users to record completed maintenance and update vehicle mileage manually.

Mileage-based reminders must be recalculated when mileage changes.

Support optional recurring maintenance schedules.

Do not include:

* Repair expenses.
* Fuel expenses.
* Insurance payments.
* Vehicle loan tracking.
* Financial reporting.

⸻

25. Travel and vacation planning

Create a travel planning module.

Trip profiles

Support:

* Trip name.
* Destination.
* Start and end dates.
* Description.
* Optional cover photo.
* Participants.
* Notes.

Travel functionality

* Upcoming trips.
* Trip countdowns.
* Daily itineraries.
* Activities.
* Saved places.
* Restaurant ideas.
* Attraction ideas.
* Reservation details entered manually.
* Optional confirmation references.
* Packing lists.
* Individual and shared packing responsibilities.
* Travel preparation checklists.
* Departure reminders.
* Travel-related memories.
* Completed trip history.

Adding a trip should update the calendar and make its countdown available on the dashboard.

Allow travel activities to be added to the relationship timeline.

Do not build:

* Vacation budgets.
* Travel expense trackers.
* Payment functionality.
* Passport or important document storage.

⸻

26. Weekly planning — Weekly Weave

Create an interactive weekly planning experience for both users.

The weekly planning workflow should include:

1. Enter or review both work schedules.
2. Confirm days off.
3. Review shared availability.
4. Suggest and vote on meals.
5. Finalize breakfast, lunch and dinner plans.
6. Generate or review grocery requirements.
7. Assign household responsibilities.
8. Review pet-care tasks.
9. Review upcoming events.
10. Plan time together.
11. Review relevant travel and vehicle reminders.

Allow both users to participate independently.

Show planning progress and completed steps.

Reopen or flag affected steps if relevant plans change.

Do not include financial planning.

⸻

27. Weekly recap

Generate an optional weekly recap containing:

* Meals prepared.
* Completed household responsibilities.
* Completed routines.
* Date nights.
* Confirmed time together.
* New relationship memories.
* Completed bucket list experiences.
* Upcoming events for the following week.

Do not create competitive scores, relationship ratings or negative comparisons.

Time together must be based on confirmed activities or manually recorded information, not assumed solely from overlapping free schedules.

Exclude private information from shared recaps.

⸻

28. Notifications and reminders

Create a centralized notification system.

Notification categories

* Work schedules.
* Calendar events.
* Meal planning.
* Grocery lists.
* Household responsibilities.
* Routines.
* Inventory.
* Relationship events.
* Anniversaries.
* Birthdays.
* Pet care.
* Vehicle maintenance.
* Travel.
* Running Late.
* Daily digests.
* Weekly planning.
* Weekly recaps.
* Automation suggestions.

Notification functionality

* In-app notification center.
* Push notifications.
* Read and unread status.
* Unread count.
* Notification badges where supported.
* Mark all as read.
* Category filtering.
* Snooze.
* Configurable reminder times.
* Quiet hours.
* Individual notification preferences.
* Privacy-safe notification previews.
* Optional notification sounds where supported.

Notifications should be actionable when appropriate.

Selecting a notification should navigate to its relevant authorized record.

Avoid excessive notifications, duplicate reminders and notification loops.

Daily digest — Weave Digest

Allow each user to choose a time to receive an optional daily summary.

Include relevant information such as:

* Work schedules.
* Upcoming events.
* Breakfast, lunch and dinner.
* Outstanding responsibilities.
* Pet-care reminders.
* Shared availability.
* Upcoming special occasions.

The digest must respect individual privacy and notification settings.

⸻

29. Universal search

Create a global search system accessible throughout the application.

Allow searching across authorized:

* Work schedules.
* Calendar events.
* Meals.
* Recipes.
* Grocery items.
* Chores.
* Routines.
* Inventory.
* Notes.
* Date ideas.
* Memories.
* Photo albums.
* Wishlists.
* Bucket list items.
* Pet records.
* Vehicle records.
* Trips.

Provide categorized search results, filters, recent searches and direct navigation to records.

All search queries must respect database-level access permissions.

Private search history must remain personal.

Do not expose another person’s restricted records through search results, autocomplete suggestions or record counts.

⸻

30. Favorites and quick access

Allow users to favorite or pin:

* Recipes.
* Meals.
* Grocery lists.
* Notes.
* Dashboard modules.
* Application pages.
* Date ideas.
* Memories.
* Countdown events.
* Frequently accessed records.

Favorites should be personal by default unless a specific shared-favorite feature is enabled.

Provide a quick-access area on the dashboard.

⸻

31. Activity history and undo

Create an activity history for relevant shared changes.

Examples:

* Work shift added.
* Work shift updated.
* Dinner plan changed.
* Grocery item added.
* Chore completed.
* Inventory updated.
* Date night scheduled.
* Trip updated.

Each activity should record:

* Acting user.
* Action.
* Affected record.
* Timestamp.
* Relevant authorized change details.

Undo and recovery

Support:

* Undoing supported recent changes.
* Restoring accidentally deleted items.
* Reopening completed tasks.
* Recovering supported previous record versions.
* A Recently Deleted section.

Use a proposed 30-day recovery period, configurable if appropriate.

Restoration must not silently overwrite newer changes made by the other user.

Private activity must only be accessible to its authorized owner.

⸻

32. Weave Assist

Create an optional intelligent assistant called Weave Assist.

Weave Assist should use authorized DayWeaver information to help both users organize their lives.

Examples of supported requests:

* When are we both off next week?
* What are we having for dinner tonight?
* What meals can we make using our existing ingredients?
* What groceries do we still need?
* What chores are outstanding?
* Suggest a date night.
* What pet-care tasks are due?
* What maintenance is coming up on our vehicles?
* Help us prepare for our next vacation.
* What is happening tomorrow?

Implementation requirements

The initial version should use deterministic application logic, search, filters, recipe matching and rule-based recommendations wherever possible.

Do not require a paid AI API.

More advanced conversational AI can be implemented later as an optional integration.

If external AI is added:

* Make the integration optional.
* Explain what information will be sent externally.
* Respect all privacy permissions.
* Never expose another user’s private information.
* Require confirmation for significant changes.
* Keep API keys server-side.
* Never require AI functionality for core application features.

⸻

33. Smart automation engine

Create a modular automation engine connecting DayWeaver’s different systems.

Approved automations

Trigger	Action
Work shift added or changed	Update dashboard, calendar and shared availability
Work schedule updated	Optionally notify partner
Both users have confirmed free time	Suggest shared activities
Meal added to planner	Identify missing ingredients
Meal changed	Recalculate affected grocery requirements
Meal completed	Offer to update pantry inventory
No dinner planned	Send optional meal planning reminder
Grocery item purchased	Offer to update inventory
Pantry ingredient expiring	Suggest relevant recipes
Household supply low	Suggest adding item to grocery list
Pet supply low	Suggest adding item to grocery list
Pet-care task completed	Synchronize task status
Chore completed	Update shared dashboard
Anniversary approaching	Provide reminder and celebration ideas
Birthday approaching	Provide reminder
Vehicle maintenance due	Generate reminder
Vacation approaching	Display packing and preparation checklists
New week begins	Generate Weekly Weave overview
Week ends	Generate optional weekly recap
Configured surprise reveal date arrives	Reveal only if explicitly authorized

Automation requirements

* Individually configurable automations.
* Shared automation settings where appropriate.
* Trigger history.
* Execution history.
* Duplicate prevention.
* Failure handling.
* Retry limits.
* Privacy-aware execution.
* Time zone support.
* Clear distinction between suggestions and confirmed actions.
* User confirmation before consequential changes.
* Ability to disable individual automations.

Use scheduled backend jobs where necessary so reminders do not depend on either user having the application open.

Do not use financial automation.

⸻

34. Application settings

Organize settings into understandable categories.

Personal settings

* Profile.
* Display name.
* Profile photograph.
* Theme.
* Appearance mode.
* Personal accent color.
* Work schedule color.
* Custom backgrounds.
* Dashboard layout.
* Navigation shortcuts.
* Favorites.
* Notifications.
* Quiet hours.
* Accessibility.
* Privacy.
* Security.
* Connected integrations.

Shared settings

* Household name.
* Couple’s photograph.
* Anniversary date.
* Household time zone.
* Shared automations.
* Household preferences.
* Authorized data exports.
* Household account management.

Accessibility

Provide:

* Reduced motion.
* Accessible contrast.
* Keyboard navigation.
* Screen reader labels.
* Visible focus indicators.
* Adjustable text sizing where practical.
* Touch-friendly controls.
* Non-color indicators for important statuses.
* Proper semantic HTML.

Target WCAG 2.2 AA accessibility where practical.

⸻

35. Progressive Web App requirements

DayWeaver must be installable on supported phones and behave as closely as possible to a native mobile application.

Requirements

* Web app manifest.
* Dedicated app icons.
* Appropriate maskable icons.
* Apple touch icons.
* Branded launch experience where supported.
* Standalone display mode.
* Service worker.
* HTTPS.
* Mobile safe-area support.
* Responsive layouts.
* Touch interactions.
* Offline support.
* Background synchronization where supported.
* Fallback synchronization when the application is reopened.
* Web Push notifications.
* App notification badges where supported.
* Automatic application updates.
* Persistent authenticated sessions.
* Optional camera and photo access.
* Installation guidance for iOS and Android.

Offline functionality

Prioritize offline support for:

* Work schedules.
* Calendar information.
* Meal plans.
* Grocery lists.
* Chores.
* Routines.

Allow supported offline edits to be queued and synchronized after reconnecting.

Clearly indicate:

* Offline status.
* Pending changes.
* Synchronization progress.
* Synchronization failures.
* Conflicting edits.

Never silently discard unsynchronized changes.

Do not cache private information in a way that exposes it to another account on the same device.

Home screen widgets

Native operating-system home screen widgets are a future optional feature.

If native widgets cannot be supported by the PWA, document the limitation and prepare for a possible companion native application later.

Do not implement fake widgets or claim unsupported platform functionality.

⸻

36. Proposed database architecture

Design a properly normalized PostgreSQL database with foreign keys, appropriate indexes, constraints and migrations.

Use the following as a starting point rather than an inflexible final schema.

Accounts and households

* profiles
* households
* household_members
* household_invitations
* user_preferences
* dashboard_preferences
* notification_preferences
* user_favorites

Calendar and availability

* work_shifts
* calendar_events
* event_participants
* availability_statuses
* availability_blocks
* schedule_import_batches
* schedule_import_entries
* running_late_alerts

Meals and groceries

* meals
* meal_participants
* recipes
* recipe_ingredients
* recipe_steps
* recipe_favorites
* meal_suggestions
* meal_votes
* leftovers
* grocery_lists
* grocery_items
* grocery_item_sources
* shopping_history

Inventory and household

* inventory_locations
* inventory_items
* inventory_adjustments
* tasks
* task_assignments
* task_subtasks
* task_recurrence_rules
* task_occurrences
* task_completion_history
* routines
* routine_steps
* routine_completions
* notes

Relationship

* relationship_settings
* date_ideas
* date_plans
* memories
* memory_photos
* photo_albums
* album_photos
* bucket_lists
* bucket_list_items
* wishlists
* wishlist_items
* countdowns
* surprise_plans
* surprise_items

Pets

* pets
* pet_care_records
* pet_appointments
* pet_medication_reminders
* pet_weight_records

Vehicles

* vehicles
* vehicle_mileage_records
* vehicle_maintenance_rules
* vehicle_service_records
* vehicle_modifications
* vehicle_renewal_reminders

Travel

* trips
* trip_participants
* trip_itinerary_items
* trip_reservations
* trip_saved_places
* packing_lists
* packing_items

Application infrastructure

* notifications
* push_subscriptions
* automation_rules
* automation_runs
* activity_logs
* weekly_plans
* weekly_plan_steps
* weekly_recaps
* deleted_records or appropriate soft-deletion mechanisms
* synchronization metadata

Refine this architecture to avoid unnecessary duplication.

For example, pet-care responsibilities and recurring chores can use the common task system instead of maintaining entirely separate completion systems.

Calendar representations of meals, trips and responsibilities should reference their source records rather than becoming conflicting duplicate records.

General database requirements

Where relevant, include:

* UUID primary keys.
* Household identifiers.
* Owner identifiers.
* Creator identifiers.
* Visibility settings.
* Creation timestamps.
* Modification timestamps.
* Deletion timestamps.
* Record version identifiers.
* Foreign keys.
* Appropriate unique constraints.
* Validation constraints.
* Time zone-aware timestamps.

Use database transactions for related changes.

Create indexes for household queries, common filters, dates, ownership, search and reminder processing.

The work shift system must not contain recurrence rules.

Create versioned SQL migration files and non-sensitive development seed data.

Never insert our real personal information into example data.

⸻

37. Security and privacy architecture

Security must be implemented from the beginning, not added as an afterthought.

Supabase security

Implement Row Level Security policies for all relevant application tables.

Enforce authorization for:

* SELECT.
* INSERT.
* UPDATE.
* DELETE.
* Realtime subscriptions.
* Storage access.
* Server-side functions.

Access must be denied by default.

All shared records must be limited to authorized household members.

All private records must be limited to the authorized owner.

Surprise Mode must receive the same strict protection.

Do not rely exclusively on frontend filtering for security.

Additional requirements

* No service-role keys in frontend code.
* No exposed server secrets.
* Secure environment variables.
* Server-side validation.
* Secure authentication.
* Rate limiting where appropriate.
* Input sanitization.
* Content Security Policy.
* Protection against cross-site scripting.
* Protection against unauthorized record access.
* Protection against malicious uploads.
* File size and type validation.
* Session expiration and revocation.
* Private storage buckets.
* Short-lived signed URLs where appropriate.
* HTTPS enforcement.
* Secure password recovery.
* No sensitive information in public logs.
* No sensitive information in analytics.
* No public user directories.
* No advertising trackers.
* No unnecessary third-party scripts.

Do not treat an unlisted URL or search engine exclusion as a security measure.

A visitor who discovers the DayWeaver subdomain must not be able to retrieve private data.

Protect preview deployments as well as production deployments.

Privacy testing

Test all private functionality using two separate accounts.

Verify that one account cannot access the other account’s private data through:

* Direct API requests.
* Modified record IDs.
* Browser developer tools.
* Realtime subscriptions.
* Storage links.
* Search queries.
* Notifications.
* Activity history.
* Data exports.
* Offline caches.

Test access revocation and account logout.

Remove or invalidate locally cached private data when appropriate.

Do not claim security features are complete until they have been implemented and tested.

⸻

38. Real-time synchronization

Use Supabase Realtime or an appropriate equivalent to synchronize authorized information between both devices.

Examples:

* One person completes a grocery item and the other immediately sees it.
* One person changes dinner and the other dashboard updates.
* One person completes a chore and the task disappears from outstanding responsibilities.
* One person adds a work shift and shared availability recalculates.

Synchronization requirements

* Initial data loading.
* Authorized live updates.
* Reconnection handling.
* Optimistic updates where appropriate.
* Server confirmation.
* Conflict detection.
* Duplicate prevention.
* Offline action queues.
* Idempotent operations.
* Record versioning.
* Appropriate rollback or correction handling.

Avoid using uncontrolled last-write-wins behavior for important records.

Use field-level merging or user-facing conflict resolution when necessary.

⸻

39. Storage, performance and backups

Optimize the application for free-tier infrastructure.

Storage

* Compress uploaded photos.
* Generate thumbnails.
* Lazy-load images.
* Use appropriate image formats.
* Limit unnecessary original file retention.
* Clean up orphaned uploads.
* Avoid duplicate files where practical.
* Display storage usage.
* Warn before reaching limits.

Performance

* Route-level code splitting.
* Lazy-load heavy modules.
* Cache non-sensitive static assets.
* Efficient database queries.
* Pagination for long histories.
* Debounced search.
* Limit unnecessary realtime subscriptions.
* Optimized animations.
* Avoid excessive network requests.
* Support slower mobile connections.

Backups and recovery

Implement authorized data exports.

Provide export formats appropriate to the data, such as JSON, CSV, ICS and authorized photo archives.

Shared exports must exclude another person’s private information.

Document database backup and recovery procedures compatible with the selected hosting plan.

Do not assume automated backups are included with free hosting.

Do not implement a general-purpose document storage module.

⸻

40. Required module interactions

DayWeaver must behave as one interconnected application.

At minimum, implement the following relationships:

Work schedules

Work schedules → calendar → dashboard → shared availability → date suggestions.

Meal planning

Meal planner → recipes → ingredient requirements → pantry inventory → grocery list.

Grocery shopping

Grocery list → shopping mode → purchase confirmation → optional inventory updates.

Household responsibilities

Chores → recurring routines → dashboard → notifications → completion history.

Pet management

Pet-care tasks → shared responsibilities → dashboard → notifications.

Pet supplies → inventory → grocery suggestions.

Relationship

Date nights → shared availability → calendar → dashboard → memories.

Completed bucket list experiences → relationship timeline.

Travel

Trips → calendar → countdowns → packing lists → reminders → memories.

Garage

Vehicle maintenance → calendar reminders → dashboard → service history.

Weekly planning

Work schedules + meals + groceries + chores + events + availability → Weekly Weave.

Weekly recap

Confirmed completed activities + memories + responsibilities → weekly recap.

All interactions must respect user privacy, authorization and automation preferences.

⸻

41. Explicit feature exclusions

The following features must not be implemented.

* Expense tracking.
* Expense splitting.
* Budgeting.
* Financial management.
* Bill tracking.
* Subscription tracking.
* Payday tracking.
* Savings goals.
* Bank account integrations.
* Financial reports.
* Financial automations.
* Grocery price tracking.
* Meal cost tracking.
* Vacation budgeting.
* Vehicle expense tracking.
* Payment processing.
* Recurring work shifts.
* Entertainment watchlists.
* Important document storage.
* General-purpose document storage.
* Home Handoff.
* Public registration.
* Public user profiles.
* Public social feeds.
* Advertisements.
* Advertising trackers.
* Mandatory paid APIs.
* Mandatory paid subscriptions.
* Mandatory location tracking.
* Background GPS monitoring.

Do not reintroduce these features under different names.

Wishlist items, reservations, regular notes, photo albums and nonfinancial shared goals remain permitted.

Recurring chores, routines, pet-care responsibilities, maintenance reminders and appropriate calendar events remain permitted.

⸻

42. Project structure and development standards

Use a clean, scalable, modular codebase.

A proposed structure is:

DayWeaver/
├── public/
│   ├── icons/
│   ├── images/
│   └── manifest.webmanifest
├── src/
│   ├── app/
│   ├── assets/
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   └── shared/
│   ├── features/
│   │   ├── auth/
│   │   ├── dashboard/
│   │   ├── calendar/
│   │   ├── schedules/
│   │   ├── availability/
│   │   ├── meals/
│   │   ├── recipes/
│   │   ├── groceries/
│   │   ├── inventory/
│   │   ├── chores/
│   │   ├── routines/
│   │   ├── notes/
│   │   ├── relationship/
│   │   ├── memories/
│   │   ├── surprises/
│   │   ├── pets/
│   │   ├── garage/
│   │   ├── travel/
│   │   ├── notifications/
│   │   ├── automations/
│   │   ├── search/
│   │   └── settings/
│   ├── hooks/
│   ├── lib/
│   ├── services/
│   ├── stores/
│   ├── styles/
│   ├── types/
│   └── utils/
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── tests/
├── tests/
├── docs/
├── .env.example
├── .gitignore
├── README.md
└── package.json

Adjust the structure when necessary to improve maintainability.

Development standards

* Type-safe code.
* Reusable components.
* Centralized design tokens.
* Consistent naming conventions.
* Modular architecture.
* Documented complex logic.
* Version-controlled database migrations.
* Secure environment configuration.
* Consistent error handling.
* Proper form validation.
* Loading states.
* Empty states.
* Offline states.
* Success states.
* Accessible controls.
* Responsive layouts.
* Automated testing.

Avoid unnecessary dependencies and overengineering.

Do not create a single enormous component containing the entire application.

⸻

43. Development phases

Implement the application in manageable phases.

Phase 1 — Application foundation

* Create the project.
* Configure the technology stack.
* Establish the Modern Slate design system.
* Implement authentication.
* Implement private household accounts.
* Implement initial database migrations.
* Implement Row Level Security.
* Build navigation.
* Build profile settings.
* Build theme switching.
* Configure the basic PWA.
* Establish deployment configuration.

Phase 2 — Daily life

* Home dashboard.
* Work schedules.
* Calendar.
* Custom schedule colors.
* Shared availability.
* Meal planning.
* Recipe library.
* Meal voting.
* Meal randomizer.
* Grocery lists.
* Initial real-time synchronization.

Phase 3 — Household management

* Pantry inventory.
* Household inventory.
* Shopping mode.
* Chores.
* Rotating responsibilities.
* Shared routines.
* Notes.
* Pet management.
* Garage.

Phase 4 — Relationship and travel

* Relationship center.
* Date night planning.
* Shared memories.
* Photo albums.
* Relationship timeline.
* Bucket lists.
* Wishlists.
* Countdowns.
* Surprise Mode.
* Travel planning.
* Packing lists.

Phase 5 — Intelligence and integrations

* Weave Assist.
* Automation engine.
* Schedule screenshot recognition.
* Running Late.
* Manual availability status.
* Notifications.
* Daily digests.
* Weekly Weave.
* Weekly recaps.
* Universal search.
* Favorites.
* Activity history.
* Undo and recovery.
* Optional external calendar integration.

Phase 6 — Production readiness

* Complete offline functionality.
* Conflict resolution.
* Security testing.
* Privacy testing.
* Cross-device testing.
* Responsive design testing.
* Accessibility testing.
* Performance optimization.
* Photo storage optimization.
* Backup and export functionality.
* Free-tier usage monitoring.
* Production deployment.
* Custom subdomain configuration.
* Mobile installation testing.

Each phase should be tested before being considered complete.

Keep the application usable throughout development.

Unfinished features should be clearly identified or disabled rather than pretending to function.

⸻

44. Testing requirements

Implement appropriate unit, integration and end-to-end tests.

Test at minimum:

* Authentication.
* Invite-only account creation.
* Maximum household membership.
* Shared and private permissions.
* Work schedule creation.
* Independent schedule colors.
* Bulk schedule entry.
* Overnight shifts.
* Time zones and daylight saving transitions.
* Absence of work shift recurrence.
* Shared availability calculation.
* Unknown schedule handling.
* Meal planning.
* Recipe ingredient calculations.
* Grocery generation.
* Duplicate grocery prevention.
* Shopping synchronization.
* Inventory adjustments.
* Chore completion.
* Recurring routines.
* Surprise Mode privacy.
* Photo storage permissions.
* Push notifications.
* Notification privacy.
* Automation duplicate prevention.
* Offline editing.
* Synchronization conflicts.
* Undo and recovery.
* Account logout.
* Theme switching.
* Independent dashboard customization.
* Mobile navigation.
* Desktop layouts.
* PWA installation.
* Accessibility.

Test supported iOS, Android and desktop browser functionality.

Never report successful tests that have not actually been executed.

Document any unsupported features, limitations or unresolved problems.

⸻

45. Deployment requirements

Prepare DayWeaver for independent deployment through Cloudflare Pages.

The production domain will be:

https://dayweave.denizen-dismeigh.com

Create documentation explaining:

* GitHub repository setup.
* Supabase project setup.
* Database migration execution.
* Authentication configuration.
* Initial household account creation.
* Required environment variables.
* Storage bucket configuration.
* Notification configuration.
* Scheduled automation configuration.
* Cloudflare Pages deployment.
* Custom subdomain connection.
* DNS configuration.
* HTTPS configuration.
* PWA installation on iPhone and Android.
* Backup and recovery.
* Application updates.

Use separate development and production configurations where appropriate.

Never expose production secrets or commit them to GitHub.

Do not modify the existing Dismeigh website or its DNS records beyond the explicitly approved DayWeaver subdomain configuration.

Do not deploy publicly or perform external account changes without authorization.

⸻

46. Free-tier requirements

The target additional monthly operating cost is $0.

Prioritize free hosting and open-source solutions.

Before committing to an external service, verify:

* Hosting limits.
* Database storage limits.
* File storage limits.
* Bandwidth limits.
* Realtime connection limits.
* Scheduled execution limits.
* Notification delivery requirements.
* Authentication email limitations.
* Project inactivity or pausing policies.
* Backup availability.
* Commercial or personal usage restrictions where applicable.

Provide alternatives if a service cannot satisfy the application requirements for free.

Never automatically purchase services, enable paid subscriptions or introduce usage-based billing.

Core DayWeaver functionality must not depend on a paid AI service.

⸻

47. Final implementation instructions

I want DayWeaver to be a complete, genuinely functional application.

Do not merely generate a visual mockup.

Do not create a dashboard where buttons appear functional but perform no actions.

Do not hardcode sample information as permanent application data.

Do not simulate backend functionality and claim it is implemented.

Do not skip security requirements.

Do not omit approved features simply to simplify development.

Do not introduce excluded features.

Do not change the approved branding or purpose of DayWeaver without discussing the change with me.

When a technical limitation exists, explain it and recommend a realistic alternative.

Use the attached Modern Slate design reference throughout development.

Prioritize a polished interface, dependable functionality, privacy, performance and ease of use.

Maintain documentation throughout development.

Create and maintain:

* README.md
* docs/PROJECT_SPECIFICATION.md
* docs/ARCHITECTURE.md
* docs/DATABASE_SCHEMA.md
* docs/SECURITY.md
* docs/DESIGN_SYSTEM.md
* docs/DEPLOYMENT.md
* docs/TESTING.md
* docs/DEVELOPMENT_PROGRESS.md

Track completed, incomplete and blocked features.

At the end of each implementation phase, provide:

* What was implemented.
* Files created or modified.
* Database changes.
* Tests performed.
* Known issues.
* Security considerations.
* Required configuration steps.
* Remaining tasks.

Initial task

Begin by reviewing this entire specification and the attached Modern Slate visual reference.

Produce a practical implementation plan, validate the proposed architecture and identify any technical limitations or dependencies.

Then begin Phase 1 using the available development environment.

If you have access to the project repository and development tools, create and modify the actual project files rather than only displaying hypothetical code.

Where credentials, external accounts or approvals are required, prepare everything that can be completed without them and provide clear instructions for the remaining configuration.

Do not repeatedly ask me questions about decisions already established in this specification.

Use sensible defaults for minor implementation details, document those decisions and ask for approval before materially changing the application scope, privacy model, visual identity, hosting architecture or cost.

The goal is to create a premium, private, interconnected couples’ lifestyle platform that my girlfriend and I can genuinely use every day.

DayWeaver by Denizen Technologies.

Your days, connected.