# HunGrab Database Design, ERD, Normalization & Technical Reference

This document maps directly to **Chapter 2**, **Chapter 4**, and **Appendix A** of the Unified Final Project Book-Bound Documentation.

---

## 1. Business Rules (Chapter 2.1)

1. Every authenticated user has exactly one `profiles` record with an enforced role (`customer`, `seller`, or `admin`). Public signups may only select `customer` or `seller`.
2. A customer may save zero or many delivery `addresses`, each with pinned `latitude` and `longitude` coordinates.
3. A seller owns a `businesses` storefront which starts in `pending` status and requires an administrator's review (`approved`, `rejected`, or `suspended`) before appearing in the customer marketplace.
4. A business can belong to one or more `categories`, and a category can apply to many businesses (M:N resolved by `business_categories`).
5. An approved business offers zero or many `products`; each product can belong to one or more `categories` (M:N resolved by `product_categories`).
6. A product must have at least one image in `product_images` (enforced by database trigger `trg_enforce_product_image`) before it can be marked `AVAILABLE`.
7. Each product may have zero or many `product_variations` (choices and add-ons).
8. An order (`orders`) belongs to one customer and one business (single-store checkout rule) and includes one or more `order_items` snapshots (M:N between `orders` and `products`).
9. Every order automatically generates one cash-based `transactions` record (`cash_on_delivery`, `cash_on_pickup`, or `cash_at_establishment`) keeping `payment_status` independent from `order_status`.
10. A dine-in `reservations` record is linked 1:1 to its `orders` record when `order_type = 'reservation'`, validating guest capacity against `max_reservation_guests`.
11. Only customers with `completed` orders may submit `reviews` for that business/product.
12. Every administrator moderation action writes an immutable entry into `audit_logs`.

---

## 2. Crow's Foot Entity-Relationship Diagram (Chapter 2.2)

```mermaid
erDiagram
    PROFILES ||--o{ ADDRESSES : "saves"
    PROFILES ||--o{ BUSINESSES : "owns"
    PROFILES ||--o{ ORDERS : "places"
    PROFILES ||--o{ FAVORITES : "bookmarks"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    PROFILES ||--o{ AUDIT_LOGS : "records"

    BUSINESSES ||--o{ BUSINESS_CATEGORIES : "has"
    CATEGORIES ||--o{ BUSINESS_CATEGORIES : "categorizes"

    BUSINESSES ||--o{ PRODUCTS : "offers"
    PRODUCTS ||--o{ PRODUCT_CATEGORIES : "has"
    CATEGORIES ||--o{ PRODUCT_CATEGORIES : "classifies"

    PRODUCTS ||--o{ PRODUCT_IMAGES : "displays"
    PRODUCTS ||--o{ PRODUCT_VARIATIONS : "configures"

    ORDERS ||--|{ ORDER_ITEMS : "contains"
    PRODUCTS ||--o{ ORDER_ITEMS : "ordered_in"

    ORDERS ||--|| TRANSACTIONS : "settled_by"
    ORDERS ||--o| RESERVATIONS : "schedules"
    ORDERS ||--o{ ORDER_STATUS_HISTORY : "tracks"
    ORDERS ||--o{ MESSAGES : "discusses"
    ORDERS ||--o{ REVIEWS : "rated_via"
```

> **Tip for 300-DPI Print Export:** Paste the `dbdiagram.io` DBML below into [dbdiagram.io](https://dbdiagram.io) and export as **PNG (2x/3x)** or **SVG** for Figure 2.1 in your `.docx` report.

---

## 3. Step-by-Step Normalization Proof (1NF → 3NF) (Chapter 2.3)

| Normal Form | Transformation / Rule Applied | Resulting Structure |
| --- | --- | --- |
| **UNF** | Raw unnormalized order/marketplace intake containing repeating product arrays, comma-separated categories, and repeating variation strings. | `raw_order(order_id, cust_name, cust_email, cust_address, biz_name, biz_categories_csv, items_list_csv, total_amount)` |
| **1NF** | Eliminate repeating groups and multi-valued CSV attributes; make every column atomic and assign keys. | `order_items_1nf(order_id, product_id, cust_id, cust_name, cust_email, biz_id, biz_name, cat_id, cat_name, product_name, qty, unit_price)` |
| **2NF** | Remove partial dependencies on the composite key `(order_id, product_id, cat_id)` by splitting into entity tables and M:N junction tables. | `orders(id, customer_id, business_id, ...)`, `products(id, business_id, name, base_price)`, `categories(id, name)`, `order_items(id, order_id, product_id, quantity, ...)`, `product_categories(product_id, category_id)`, `business_categories(business_id, category_id)` |
| **3NF** | Remove transitive dependencies where non-key columns depend on another non-key attribute (e.g., customer details depend on `customer_id`, store details depend on `business_id`, payment status depends on `transaction.id`, delivery coordinates depend on `address.id`). | Separate `profiles`, `addresses`, `businesses`, `products`, `product_images`, `product_variations`, `orders`, `order_items`, `reservations`, `transactions`, `reviews`, `favorites`, `notifications`, `announcements`, `audit_logs`, `messages`. Every non-key column depends solely on its own table's Primary Key. |

---

## 4. Complete Data Dictionary (Chapter 2.4)

| Table Name | Primary Key | Key Foreign Keys | Key Constraints & Purpose |
| --- | --- | --- | --- |
| `profiles` | `id (UUID)` | `id -> auth.users(id)` | Stores role (`customer`/`seller`/`admin`), status, default lat/lng, `preferred_range_km`. |
| `addresses` | `id (UUID)` | `user_id -> profiles(id)` | Customer delivery addresses with pinned `latitude` / `longitude`. |
| `categories` | `id (UUID)` | — | Global categories (`scope`: `business`/`product`/`both`). |
| `businesses` | `id (UUID)` | `owner_id -> profiles(id)` | Storefronts with approval status, store status, hours, and shop map coordinates. |
| `business_categories` | `(business_id, category_id)` | `businesses(id)`, `categories(id)` | M:N junction linking stores to multiple categories. |
| `products` | `id (UUID)` | `business_id -> businesses(id)` | Menu items (`base_price >= 0`, `stock_quantity >= 0`, `availability_status` CHECK). |
| `product_categories` | `(product_id, category_id)` | `products(id)`, `categories(id)` | M:N junction linking products to categories. |
| `product_images` | `id (UUID)` | `product_id -> products(id)` | Up to 5 uploaded Supabase Storage photos per product. |
| `product_variations` | `id (UUID)` | `product_id -> products(id)` | Choice groups and optional add-ons with `price_delta`. |
| `promotions` | `id (UUID)` | `business_id -> businesses(id)` | Store or platform-wide percentage/fixed discount codes. |
| `orders` | `id (UUID)` | `customer_id`, `business_id`, `address_id` | Delivery/Pickup/Reservation orders with `schedule_mode` (`right_away`/`scheduled`) & snapshot totals. |
| `order_items` | `id (UUID)` | `order_id`, `product_id` | M:N junction with historical item snapshots (`product_name_snapshot`, `product_image_snapshot`). |
| `reservations` | `id (UUID)` | `order_id`, `customer_id`, `business_id` | Dine-in table reservations (`guest_count > 0`, `reservation_date`, `reservation_time`). |
| `transactions` | `id (UUID)` | `order_id`, `customer_id`, `business_id` | Cash payment tracking (`cash_on_delivery`/`cash_on_pickup`/`cash_at_establishment`). |
| `order_status_history` | `id (UUID)` | `order_id`, `changed_by` | Audit trail of every order lifecycle status update. |
| `reviews` | `id (UUID)` | `order_id`, `customer_id`, `business_id`, `product_id` | Verified completed-order ratings (`1-5`) with `UNIQUE (order_id, customer_id, product_id)`. |
| `favorites` | `id (UUID)` | `user_id`, `business_id`, `product_id` | M:N junction for saved products & stores. |
| `notifications` | `id (UUID)` | `user_id -> profiles(id)` | Real-time alerts for orders, inventory, approvals, and announcements. |
| `announcements` | `id (UUID)` | `created_by -> profiles(id)` | Admin marketplace announcements. |
| `audit_logs` | `id (UUID)` | `admin_id -> profiles(id)` | Immutable log of admin approvals, rejections, and suspensions. |
| `messages` | `id (UUID)` | `order_id`, `sender_id` | Customer–seller chat scoped to an order. |

---

## 5. Verification Test Matrix (Chapter 4.4)

Covers all 40 test scenarios from the Project Specification including Customer/Seller/Admin auth, RBAC isolation, mandatory product picture validation (`trg_enforce_product_image`), unavailable/sold-out/suspended checkout rejection (`place_order_secure`), interactive map pinning, km proximity filtering, scheduling (`right_away` vs `scheduled`), CSV exports, RLS checks, and responsive 375px + 1280px layouts.
