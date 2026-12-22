# PRMS Extractable Components

## DashboardShell
- Source: `components/layout/DashboardShell.tsx`
- Category: layout
- Description: Responsive authenticated application shell with role-aware grouped navigation.
- Extractable props: `userRole`, `userEmail`, `children`.
- Hardcoded: PRMS brand mark, navigation labels, icons, active-route behavior, CSS.

## Button
- Source: `components/ui/Button.tsx`
- Category: basic
- Description: Primary, secondary, outline, ghost, and danger action primitive.
- Extractable props: `variant`, `size`, `isLoading`, `fullWidth`, `disabled`.
- Hardcoded: labels, icons, CSS.

## Card
- Source: `components/ui/Card.tsx`
- Category: basic
- Description: Surface container and header/content/footer primitives.
- Extractable props: `interactive`, `className`.
- Hardcoded: spacing, borders, shadows, CSS.

## Input
- Source: `components/ui/Input.tsx`
- Category: basic
- Description: Accessible labeled text input with validation and helper text.
- Extractable props: `label`, `error`, `helperText`, `startIcon`, standard input props.
- Hardcoded: icons, CSS.

## Select
- Source: `components/ui/Select.tsx`
- Category: basic
- Description: Accessible labeled select with options and validation.
- Extractable props: `options`, `placeholder`, `label`, `error`, `helperText`.
- Hardcoded: chevron icon, CSS.

## Textarea
- Source: `components/ui/Textarea.tsx`
- Category: basic
- Description: Accessible labeled multi-line input.
- Extractable props: `label`, `error`, `helperText`, `rows`.
- Hardcoded: CSS.

## Badge
- Source: `components/ui/Badge.tsx`
- Category: basic
- Description: Semantic status and label badge.
- Extractable props: `variant`, `dot`, `children`.
- Hardcoded: status color mapping, CSS.

## Table
- Source: `components/ui/Table.tsx`
- Category: basic
- Description: Clinical table and empty-state primitives.
- Extractable props: `className`, `title`, `description`, `action`, `icon`.
- Hardcoded: table structure, empty-state icon, CSS.

## Modal
- Source: `components/ui/Modal.tsx`
- Category: basic
- Description: Accessible modal dialog with focus and Escape handling.
- Extractable props: `isOpen`, `onClose`, `title`, `description`, `footer`, `maxWidth`.
- Hardcoded: close icon, CSS.

## Dropdown
- Source: `components/ui/Dropdown.tsx`
- Category: basic
- Description: Accessible dropdown menu with outside-click and Escape dismissal.
- Extractable props: `align`, `menuLabel`, `trigger`, `children`.
- Hardcoded: menu structure, CSS.

## Pagination
- Source: `components/ui/Pagination.tsx`
- Category: basic
- Description: Accessible dataset pagination controls.
- Extractable props: `currentPage`, `totalItems`, `pageSize`, `onPageChange`.
- Hardcoded: labels, icons, CSS.
