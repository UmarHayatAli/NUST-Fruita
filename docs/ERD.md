# NUST FRUITA: Entity Relationship Diagram

19 entities and 31 relationships, drawn from the final schema in `db/migrations/` (spec section
19, plus `order_slot_changes` from V095 and `password_reset_requests` from V100, D81). GitHub draws the diagram below automatically. For the report, paste the Mermaid code into
https://mermaid.live and export it as PNG.

Notes:

- `PK` primary key, `FK` foreign key, `UK` unique key.
- Four columns exist only to support constraints or are derived, and are left out of the
  diagram (spec 7.3): `addresses.default_owner` (at most one default address per user, BR8),
  `deliveries.active_order_id` (at most one non-FAILED delivery per order, BR15),
  `password_reset_requests.open_user_id` (at most one waiting reset request per customer, D81)
  and `order_items.line_total` (a STORED generated column = `quantity × unit_price`).
- `orders` – `deliveries` is **1 : 0..N** (change C1): FAILED attempts are kept for rider
  statistics and a new attempt gets a new row. `deliveries.order_id` is a FK, not unique.
- Identifying relationships: users–riders, users–wishlist_items, products–wishlist_items.

```mermaid
erDiagram
    USERS ||--o{ ADDRESSES : saves
    USERS ||--o| RIDERS : "is a (subtype)"
    USERS ||--o| CARTS : owns
    USERS ||--o{ ORDERS : places
    USERS ||--o{ REVIEWS : writes
    USERS ||--o{ WISHLIST_ITEMS : saves
    USERS ||--o{ ORDER_STATUS_HISTORY : "changed by"
    USERS |o--o{ SITE_SETTINGS : "last edited by"
    HOSTELS |o--o{ ADDRESSES : "located in"
    HOSTELS |o--o{ ORDERS : "delivered to"
    CATEGORIES |o--o{ CATEGORIES : "parent of"
    CATEGORIES ||--o{ PRODUCTS : classifies
    PRODUCTS ||--o{ CART_ITEMS : "added as"
    PRODUCTS ||--o{ ORDER_ITEMS : "sold as"
    PRODUCTS ||--o{ WISHLIST_ITEMS : "saved in"
    PRODUCTS ||--o{ REVIEWS : "rated in"
    CARTS ||--o{ CART_ITEMS : contains
    DELIVERY_SLOTS ||--o{ ORDERS : "scheduled in"
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--|| PAYMENTS : "settled by"
    ORDERS ||--o{ DELIVERIES : "attempted as"
    ORDERS ||--|{ ORDER_STATUS_HISTORY : logs
    RIDERS ||--o{ DELIVERIES : performs
    RIDERS |o--o{ PAYMENTS : collects
    ORDER_ITEMS ||--o| REVIEWS : "reviewed in"
    ORDERS ||--o{ ORDER_SLOT_CHANGES : "moved by"
    DELIVERY_SLOTS ||--o{ ORDER_SLOT_CHANGES : "old slot"
    DELIVERY_SLOTS ||--o{ ORDER_SLOT_CHANGES : "new slot"
    USERS ||--o{ ORDER_SLOT_CHANGES : "changed by"
    USERS ||--o{ PASSWORD_RESET_REQUESTS : "asks for"
    USERS |o--o{ PASSWORD_RESET_REQUESTS : "handled by"

    USERS {
        int user_id PK
        varchar full_name
        varchar email UK
        varchar phone
        varchar password_hash
        enum role "CUSTOMER, ADMIN, RIDER"
        enum user_type "STUDENT, STAFF, EXTERNAL"
        varchar nust_reg_no UK
        enum status "ACTIVE, BLOCKED"
        boolean must_change_password
        varchar blocked_reason
        timestamp blocked_at
        timestamp created_at
        timestamp last_login_at
    }
    RIDERS {
        int rider_id PK, FK "= users.user_id"
        varchar vehicle_type
        boolean is_available
    }
    HOSTELS {
        int hostel_id PK
        varchar hostel_name UK
        enum gender_type "MALE, FEMALE"
        boolean is_active
    }
    ADDRESSES {
        int address_id PK
        int user_id FK
        enum address_type "HOSTEL, HOME"
        int hostel_id FK
        varchar block_or_wing
        varchar room_no
        varchar house_no
        varchar street_area
        varchar city
        varchar landmark
        boolean is_default
    }
    CATEGORIES {
        int category_id PK
        varchar category_name UK
        int parent_category_id FK
    }
    PRODUCTS {
        int product_id PK
        int category_id FK
        varchar product_name
        text description
        varchar health_tip
        enum unit "KG, DOZEN, PIECE"
        decimal price
        decimal stock_qty
        int low_stock_threshold
        timestamp low_stock_since
        varchar origin
        varchar image_url
        boolean is_featured
        boolean is_active
        timestamp created_at
    }
    CARTS {
        int cart_id PK
        int user_id FK, UK
        timestamp updated_at
    }
    CART_ITEMS {
        int cart_item_id PK
        int cart_id FK "UK with product_id"
        int product_id FK
        decimal quantity
    }
    WISHLIST_ITEMS {
        int user_id PK, FK
        int product_id PK, FK
        timestamp added_at
    }
    SITE_SETTINGS {
        varchar setting_key PK
        text setting_value
        int updated_by FK
        timestamp updated_at
    }
    DELIVERY_SLOTS {
        int slot_id PK
        date slot_date "UK with start_time"
        time start_time
        time end_time
        int max_orders
        boolean is_active
    }
    ORDERS {
        int order_id PK
        int user_id FK
        int slot_id FK
        varchar whatsapp_number "snapshot"
        enum delivery_type "HOSTEL, HOME"
        int hostel_id FK "snapshot address"
        varchar block_or_wing
        varchar room_no
        varchar house_no
        varchar street_area
        varchar city
        varchar landmark
        varchar customer_note
        decimal total_amount "snapshot"
        enum order_status "6 states"
        timestamp placed_at
    }
    ORDER_ITEMS {
        int order_item_id PK
        int order_id FK "UK with product_id"
        int product_id FK
        decimal quantity
        decimal unit_price "price at purchase"
    }
    PAYMENTS {
        int payment_id PK
        int order_id FK, UK
        decimal amount "= total_amount"
        enum status "PENDING, COLLECTED, CANCELLED"
        int collected_by FK
        timestamp collected_at
    }
    DELIVERIES {
        int delivery_id PK
        int order_id FK
        int rider_id FK
        enum delivery_status "ASSIGNED, PICKED_UP, DELIVERED, FAILED"
        timestamp assigned_at
        timestamp picked_up_at
        timestamp delivered_at
        char delivery_code "4 digits"
        int code_attempts "0 to 5"
        varchar override_reason
        varchar failure_reason
    }
    ORDER_STATUS_HISTORY {
        int history_id PK
        int order_id FK
        enum status "same 6 states"
        int changed_by FK
        timestamp changed_at
    }
    ORDER_SLOT_CHANGES {
        int change_id PK
        int order_id FK
        int old_slot_id FK
        int new_slot_id FK
        int changed_by FK
        timestamp changed_at
        varchar reason "what the customer is told (V110)"
        timestamp seen_at "NULL = new notification"
    }
    PASSWORD_RESET_REQUESTS {
        int request_id PK
        int user_id FK
        char token_hash UK "SHA-256 of the browser's token"
        char request_code "4 characters"
        enum status "PENDING, APPROVED, REJECTED, CLOSED"
        varchar temp_password_enc "encrypted, only while APPROVED"
        timestamp requested_at
        timestamp expires_at
        int handled_by FK
        timestamp handled_at
    }
    REVIEWS {
        int review_id PK
        int order_item_id FK, UK
        int user_id FK "copied, checked by trigger"
        int product_id FK "copied by trigger"
        tinyint rating "1 to 5"
        varchar comment
        timestamp created_at
    }
```
