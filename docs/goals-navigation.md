# Goals navigation

Calendar's completed-task page has been removed, including its month queries,
view helpers, and action revalidation calls. Task records and completion history
remain in the database. Shared Philippine date handling remains available to
Board and Schedule.

Main navigation now reads Board, Schedule, Goals, Analytics, Notifications on
desktop and mobile. Goals lives at `app/user/goals` (`/user/goals`) and uses the
existing authenticated app shell. It is a placeholder; goal creation and tracking
have not been implemented. The removed `/user/calendar` route has no replacement
redirect and returns the standard not-found page for signed-in users.
