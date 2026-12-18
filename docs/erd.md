# EasyBillz — Entity Relationship Diagram

All tenant tables carry `org_id` (organization = tenant) and most carry a
nullable `branch_id` (`NULL` = org-wide master data). Primary keys are UUID
strings; money columns are `Numeric(14,2)`; `created_at`/`updated_at` are
timezone-aware timestamps. JSON columns snapshot structured data (order
items, variants/add-ons, recipe lines, supplier price lists, settings,
plan features/limits, audit details).

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ BRANCHES : has
    ORGANIZATIONS ||--o{ USERS : has
    ORGANIZATIONS ||--o{ SUBSCRIPTION_PAYMENTS : pays
    PLANS ||--o{ ORGANIZATIONS : "plan_code"
    PLANS ||--o{ SUBSCRIPTION_PAYMENTS : "plan_code"

    BRANCHES ||--o{ RESTAURANT_TABLES : has
    BRANCHES ||--o{ ORDERS : receives
    BRANCHES ||--o{ KITCHEN_TICKETS : has
    BRANCHES ||--o{ KITCHEN_STATIONS : has
    BRANCHES ||--o{ CASH_SESSIONS : has
    BRANCHES ||--o{ STOCK : holds
    BRANCHES ||--o{ MENU_BRANCH_OVERRIDES : overrides

    MENU_CATEGORIES ||--o{ MENU_PRODUCTS : groups
    MENU_PRODUCTS ||--o{ MENU_BRANCH_OVERRIDES : "price/availability"
    MENU_PRODUCTS ||--o{ RECIPES : "made from"
    KITCHEN_STATIONS ||--o{ MENU_PRODUCTS : "station_id"
    KITCHEN_STATIONS ||--o{ KITCHEN_TICKETS : routes

    RESTAURANT_TABLES ||--o{ ORDERS : "table_id"
    CUSTOMERS ||--o{ ORDERS : "customer_id"
    CUSTOMERS ||--o{ LOYALTY_TRANSACTIONS : earns
    CUSTOMERS ||--o{ FEEDBACK : gives
    ORDERS ||--o{ PAYMENTS : "payments + refunds"
    ORDERS ||--o{ KITCHEN_TICKETS : "KOTs"
    ORDERS ||--o{ FEEDBACK : "order_id"
    CASH_SESSIONS ||--o{ PAYMENTS : "cash_session_id"
    COUPONS ||--o{ ORDERS : "coupon_code"

    INGREDIENTS ||--o{ STOCK : "per branch"
    INGREDIENTS ||--o{ STOCK_BATCHES : batched
    INGREDIENTS ||--o{ WASTAGE : wasted
    INGREDIENTS ||--o{ STOCK_TRANSFERS : moved
    SUPPLIERS ||--o{ STOCK_BATCHES : "supplier_id"
    SUPPLIERS ||--o{ PURCHASE_ORDERS : supplies
    SUPPLIERS ||--o{ GRNS : delivers
    SUPPLIERS ||--o{ PURCHASE_INVOICES : bills
    SUPPLIERS ||--o{ SUPPLIER_PAYMENTS : paid
    SUPPLIERS ||--o{ PURCHASE_RETURNS : returns
    PURCHASE_ORDERS ||--o{ GRNS : "received as"
    GRNS ||--o{ PURCHASE_INVOICES : "grn_id"
    GRNS ||--o{ PURCHASE_RETURNS : "grn_id"
    PURCHASE_INVOICES ||--o{ SUPPLIER_PAYMENTS : "purchase_invoice_id"

    EXPENSE_CATEGORIES ||--o{ EXPENSES : categorizes
    EMPLOYEES ||--o{ ATTENDANCE : marks
    EMPLOYEES ||--o{ SHIFTS : works
    USERS ||--o{ EMPLOYEES : "user_id (login)"
    USERS ||--o{ AUDIT_LOGS : acts
    ORGANIZATIONS ||--o{ AUDIT_LOGS : scoped

    ORGANIZATIONS {
        string id PK
        string name
        string slug UK
        string email
        string phone
        string gstin
        string city
        string state
        string status "active|suspended|trial"
        string plan_code FK
        json settings
    }
    BRANCHES {
        string id PK
        string org_id FK
        string name
        string code UK "QR link code"
        string address
        string city
        string phone
        string gstin
        boolean is_active
        json settings
    }
    USERS {
        string id PK
        string org_id FK "null for super_admin"
        string name
        string email UK
        string password_hash
        string role "super_admin|owner|manager|cashier|kitchen|waiter"
        json branch_ids "empty = all org branches"
        boolean is_active
    }
    PLANS {
        string id PK
        string code UK "starter|growth|pro"
        string name
        decimal monthly_price "owner-adjustable"
        decimal annual_price "10x monthly"
        json features
        json limits
        boolean is_active
    }
    SUBSCRIPTION_PAYMENTS {
        string id PK
        string org_id FK
        string plan_code FK
        decimal amount
        string billing_cycle
        string status "paid|pending|placeholder_unpaid"
        string method
        string reference
    }
    FEATURE_FLAGS {
        string id PK
        string key UK
        boolean enabled
        string org_id "null = platform-wide"
    }
    AUDIT_LOGS {
        string id PK
        string org_id FK
        string user_id FK
        string user_email
        string action
        string entity
        string entity_id
        json details
    }
    MENU_CATEGORIES {
        string id PK
        string org_id FK
        string branch_id FK "null = org-wide"
        string name
        int sort_order
        string station_id FK
        boolean is_active
    }
    MENU_PRODUCTS {
        string id PK
        string org_id FK
        string category_id FK
        string name
        decimal price
        decimal cost_price
        decimal gst_rate
        boolean is_veg
        boolean is_available
        string station_id FK
        json variants "id,name,price(absolute)"
        json addons "id,name,price(extra)"
        json tags
    }
    MENU_BRANCH_OVERRIDES {
        string id PK
        string org_id FK
        string branch_id FK
        string product_id FK
        decimal price "nullable"
        boolean is_available "nullable"
    }
    RESTAURANT_TABLES {
        string id PK
        string org_id FK
        string branch_id FK
        string name
        string code "QR table code"
        int capacity
        string status "available|occupied|reserved|cleaning"
        string zone
    }
    ORDERS {
        string id PK
        string org_id FK
        string branch_id FK
        string order_number
        string order_type "dine_in|takeaway|delivery"
        string status "pending..completed|cancelled"
        string table_id FK
        string customer_id FK
        string customer_name
        string customer_phone
        json items "snapshotted lines"
        decimal subtotal
        decimal discount_amount
        decimal taxable_amount
        decimal cgst_amount
        decimal sgst_amount
        decimal round_off
        decimal total
        decimal paid_amount
        decimal refunded_amount
        string payment_status "unpaid|partial|paid"
        string coupon_code
        string source "pos|qr"
        boolean inventory_deducted
    }
    PAYMENTS {
        string id PK
        string org_id FK
        string branch_id FK
        string order_id FK
        decimal amount "negative = refund"
        string method "cash|card|upi"
        string kind "payment|refund"
        string reference
        string cash_session_id FK
    }
    KITCHEN_STATIONS {
        string id PK
        string org_id FK
        string branch_id FK
        string name
        string code
        boolean is_active
    }
    KITCHEN_TICKETS {
        string id PK
        string org_id FK
        string branch_id FK
        string order_id FK
        string order_number
        string station_id FK
        string station_name
        string status "pending|preparing|ready|served|cancelled"
        json items
        string priority
    }
    CASH_SESSIONS {
        string id PK
        string org_id FK
        string branch_id FK
        string opened_by
        decimal opening_amount
        decimal closing_amount
        decimal expected_amount
        decimal difference
        string status "open|closed"
    }
    INGREDIENTS {
        string id PK
        string org_id FK
        string branch_id FK "null = org-wide"
        string name
        string unit
        string category
        decimal cost_per_unit
        decimal reorder_level
        boolean is_active
    }
    STOCK {
        string id PK
        string org_id FK
        string branch_id FK
        string ingredient_id FK
        decimal quantity
    }
    STOCK_BATCHES {
        string id PK
        string org_id FK
        string branch_id FK
        string ingredient_id FK
        string batch_code
        decimal quantity
        decimal cost_per_unit
        string expiry_date
        string supplier_id FK
    }
    WASTAGE {
        string id PK
        string org_id FK
        string branch_id FK
        string ingredient_id FK
        decimal quantity
        string reason
        decimal cost
    }
    STOCK_TRANSFERS {
        string id PK
        string org_id FK
        string ingredient_id FK
        string from_branch_id FK
        string to_branch_id FK
        decimal quantity
        string status
    }
    RECIPES {
        string id PK
        string org_id FK
        string product_id FK
        string name
        json lines "ingredient_id,quantity,unit"
        decimal yield_quantity
    }
    SUPPLIERS {
        string id PK
        string org_id FK
        string name
        string contact_name
        string email
        string phone
        string gstin
        json price_list "ingredient_id,price"
        boolean is_active
    }
    PURCHASE_ORDERS {
        string id PK
        string org_id FK
        string branch_id FK
        string po_number
        string supplier_id FK
        string status "draft|sent|partially_received|received|cancelled"
        json items
        decimal subtotal
        decimal gst_amount
        decimal total
        string expected_date
    }
    GRNS {
        string id PK
        string org_id FK
        string branch_id FK
        string grn_number
        string purchase_order_id FK
        string supplier_id FK
        json items
        decimal total
        string status
    }
    PURCHASE_INVOICES {
        string id PK
        string org_id FK
        string branch_id FK
        string invoice_number
        string supplier_id FK
        string grn_id FK
        decimal subtotal
        decimal gst_amount
        decimal total
        decimal paid_amount
        string status
        string due_date
    }
    SUPPLIER_PAYMENTS {
        string id PK
        string org_id FK
        string supplier_id FK
        string purchase_invoice_id FK
        decimal amount
        string method
        string reference
    }
    PURCHASE_RETURNS {
        string id PK
        string org_id FK
        string branch_id FK
        string supplier_id FK
        string grn_id FK
        json items
        decimal total
        string reason
        string status
    }
    EXPENSE_CATEGORIES {
        string id PK
        string org_id FK
        string name
        boolean is_active
    }
    EXPENSES {
        string id PK
        string org_id FK
        string branch_id FK
        string category_id FK
        string category_name
        string title
        decimal amount
        string expense_date
        string payment_method
        string status "pending|approved|rejected"
        string approved_by
    }
    EMPLOYEES {
        string id PK
        string org_id FK
        string branch_id FK
        string user_id FK "nullable login link"
        string name
        string email
        string phone
        string role
        decimal salary
        string joining_date
        boolean is_active
    }
    ATTENDANCE {
        string id PK
        string org_id FK
        string branch_id FK
        string employee_id FK
        string date
        string status "present|absent|half_day|leave"
        string check_in
        string check_out
    }
    SHIFTS {
        string id PK
        string org_id FK
        string branch_id FK
        string employee_id FK
        string date
        string start_time
        string end_time
        string role
    }
    CUSTOMERS {
        string id PK
        string org_id FK
        string branch_id FK
        string name
        string phone
        string email
        int loyalty_points
        decimal total_spent
        int visit_count
        json tags
    }
    LOYALTY_TRANSACTIONS {
        string id PK
        string org_id FK
        string branch_id FK
        string customer_id FK
        int points "+ earn / - redeem"
        string reason
    }
    COUPONS {
        string id PK
        string org_id FK
        string code
        string discount_type "percent|flat"
        decimal discount_value
        decimal min_order_amount
        decimal max_discount
        string valid_from
        string valid_until
        int usage_limit
        int used_count
        boolean is_active
    }
    FEEDBACK {
        string id PK
        string org_id FK
        string customer_id FK
        string order_id FK
        int rating
        string comment
        string customer_name
    }
```
