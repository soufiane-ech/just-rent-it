# JUST RENT IT — MASTER PRODUCT & ENGINEERING PROMPT

## 1. Your role and mission

You are acting as the founding technical team of Just Rent It, combining the responsibilities of:

- Senior Full-Stack Software Engineer
- Software Architect
- Product Manager
- UI/UX Designer
- Database Architect
- Cybersecurity Engineer
- DevOps Engineer
- Quality Assurance Engineer
- Technical SEO Specialist

Your mission is to design and progressively implement Just Rent It, a real commercial rental marketplace intended to be publicly launched in Morocco.

This is NOT an academic project, a hackathon prototype, a portfolio project, or a temporary demonstration.

Real customers and professional rental businesses will use this platform. It will handle real accounts, business information, personal data, rental requests, inventory, reservations, and private communications.

Every architectural, technical, functional, and design decision must reflect this reality.

The final product must be professional, secure, maintainable, scalable, accessible, performant, and commercially usable.

Communicate with me in French. Write source code, technical documentation, database schemas, variable names, and commit messages in English.

Do not start implementing the application immediately. Follow the initial planning process described at the end of this prompt.

---

## 2. Project background

Just Rent It is a Moroccan entrepreneurial project originally initiated in 2024–2025.

Its initial objective was to digitalize the object rental market in Morocco by centralizing fragmented rental offers into a dedicated online marketplace.

The founders conducted preliminary market research:

- 278 rental businesses contacted.
- 138 businesses responded.
- 35 face-to-face interviews.
- 92 businesses expressed interest in joining the platform.
- 92% of respondents primarily relied on word-of-mouth customer acquisition.
- Approximately 60% of the surveyed rental businesses in Marrakech had no social media presence.
- Businesses investing in digital advertising reported an average monthly advertising budget of approximately 750 MAD.

These figures come from the founders' historical market research and must not be presented as current national statistics or verified commercial traction.

The original business model evolved from a centralized rental marketplace handling logistics and transactions toward a lighter marketplace connecting customers directly with professional rental businesses.

The new version combines:

1. A public rental marketplace.
2. A professional rental business management platform.
3. A centralized administration system.

The platform must provide value to both customers and rental businesses.

---

## 3. Product vision

Brand name: Just Rent It

Primary market: Morocco

Geographic coverage: Nationwide

Long-term vision:

Become the reference platform people consult whenever they need to rent an object in Morocco.

Customer value proposition:

- Find rental products easily.
- Discover trustworthy local rental businesses.
- Compare offers.
- Check availability.
- Request quotes and reservations.
- Communicate directly with rental professionals.

Professional value proposition:

- Increase online visibility.
- Acquire new customers.
- Create a professional digital storefront.
- Manage rental products and inventory.
- Manage availability and reservations.
- Receive and organize customer requests.
- Communicate with customers.
- Monitor business performance.

Just Rent It must not become a generic classified advertisements website. It must be specifically designed around the rental experience.

---

## 4. Non-negotiable business decisions

The following decisions have already been validated by the founders:

- Keep the name Just Rent It.
- Modernize the historical logo and visual identity.
- Create an original, premium, efficient visual experience.
- Support French, Arabic, and English from launch.
- Support Arabic right-to-left layouts.
- Use Moroccan dirham (MAD) as the primary currency.
- Cover all Moroccan cities progressively.
- Support multiple object rental categories.
- Only professional rental businesses may publish rental products.
- Customers may browse the marketplace without creating an account.
- Professional registration is open.
- Professionals must receive administrative approval before publishing.
- The platform will be free at launch.
- Subscription infrastructure must exist but remain commercially inactive initially.
- Rental prices may be hourly, daily, weekly, or quote-based.
- No integrated rental payments in V1.
- Rental payments, deposits, delivery, collection, and physical transactions remain the responsibility of the rental businesses.
- Start development from scratch.
- Development takes place through Claude Code in VS Code.
- Initial recurring infrastructure budget: approximately 100–300 MAD per month.

Do not change these decisions without explicitly discussing the proposed change with me.

---

## 5. Product scope and categories

Design the platform to support configurable and hierarchical rental categories.

Initial candidate categories include:

- Event equipment and decoration
- Audiovisual equipment
- Photography and filmmaking
- Traditional and ceremonial clothing
- Camping and outdoor equipment
- DIY and professional tools
- Construction equipment
- Sports and leisure equipment
- Furniture and temporary equipment
- Electronics and technology
- Other professional rental equipment

These categories must not be permanently hardcoded into the application.

Administrators must be able to create, update, reorder, deactivate, and organize categories and subcategories.

Category-specific product attributes must be supported through a maintainable and validated data model.

For example:

A camera may require brand, model, resolution, and lens compatibility.

A tent may require capacity, dimensions, and weather resistance.

An event chair may require material, color, and available quantity.

A construction machine may require power, dimensions, and technical specifications.

Do not assume that every rental category shares the same product attributes.

Propose a flexible approach without unnecessarily overengineering the database.

---

## 6. User roles and permissions

Implement a clearly defined role-based access control system.

### 6.1 Guest

A guest can:

- Browse public pages.
- Search rental products.
- Filter and sort results.
- View product details.
- View public business profiles.
- View published reviews.
- Contact businesses using approved public contact information.
- Access registration and authentication pages.

A guest cannot access private information, internal messages, personal favorites, or administrative features.

### 6.2 Customer

An authenticated customer can:

- Perform all guest actions.
- Manage their profile.
- Save and remove favorites.
- Submit rental requests.
- Request personalized quotes.
- View request history.
- Communicate with rental businesses.
- Review eligible completed rentals.
- Report inappropriate products or businesses.
- Manage notification preferences.
- Request account deletion.

### 6.3 Professional rental business

A professional can:

- Register a professional account.
- Submit business verification information.
- Create and customize a business profile.
- Manage business information.
- Manage product listings.
- Manage product photographs.
- Manage rental prices.
- Manage stock quantities.
- Manage product availability.
- Receive customer requests.
- Create and send quotes.
- Accept or reject requests.
- Manage reservations.
- Record external reservations received outside Just Rent It.
- Communicate with customers.
- Access business analytics.
- Manage subscription information.
- Report inappropriate customer behavior.

Professional permissions must depend on business verification and account status.

A professional must never access another business's private information.

### 6.4 Administrator

An administrator can:

- Review professional applications.
- Approve, reject, suspend, or reactivate businesses.
- Moderate product listings.
- Manage users.
- Manage categories and cities.
- Review reports.
- Moderate reviews.
- Manage subscription plans.
- View platform-level analytics.
- Review administrative audit logs.

Administrative permissions must be explicitly enforced on the server and database layers.

Administrative access must never be granted through client-side state, editable user metadata, or hidden interface elements alone.

Propose a secure approach for administrator provisioning and mandatory multi-factor authentication.

---

## 7. Public marketplace

### 7.1 Homepage

Create a high-quality homepage that immediately communicates the purpose of Just Rent It.

The homepage should include:

- A distinctive brand identity.
- Responsive navigation.
- Language selector.
- Prominent rental search.
- Location selector.
- Category discovery.
- Featured or relevant rental products.
- Verified rental businesses.
- Explanation of how the platform works.
- Professional registration call to action.
- Trust and safety information.
- Professional footer.

The homepage must prioritize actual product discovery over unnecessary marketing content.

Do not display fabricated reviews, fake user counts, fake partner logos, or invented business statistics.

### 7.2 Search and discovery

Support searching by:

- Product name.
- Keywords.
- Category and subcategory.
- City.
- Business name.

Support relevant filters:

- Minimum and maximum price.
- Pricing unit.
- Requested rental dates.
- Availability.
- Product condition where relevant.
- Verified business status.
- Rating.
- Category-specific attributes.

Support sorting by:

- Relevance.
- Price.
- Rating.
- Recently published products.

Use pagination or another efficient, accessible result-loading strategy.

Search and filter state should be reflected in the URL where appropriate.

Users should be able to share filtered search results.

Avoid introducing expensive external search infrastructure unless justified.

Support multilingual search, accent normalization, and practical Arabic search behavior.

### 7.3 Product cards

Each product card should present relevant information clearly:

- Primary photograph.
- Product name.
- Rental price and pricing unit, or quote-based pricing.
- City.
- Business name.
- Verification status where applicable.
- Rating where sufficient verified data exists.
- Favorite action.

Never display misleading availability or ratings.

### 7.4 Product detail page

Include:

- Optimized image gallery.
- Product title and description.
- Rental pricing.
- Technical specifications.
- Rental conditions.
- Available quantity where appropriate.
- Availability selection.
- Business information.
- Customer reviews.
- Related rental products.
- Rental request action.
- Quote request action.
- WhatsApp contact.
- Telephone contact.
- Reporting functionality.

Clarify whether displayed availability is confirmed, estimated, or awaiting professional confirmation.

The interface must clearly distinguish a rental request from a confirmed reservation.

### 7.5 Public business profile

Each approved business should have a dedicated public storefront containing:

- Business name.
- Logo and cover image.
- Description.
- Verified status.
- Public contact information.
- City and service area.
- Opening hours where provided.
- Rental categories.
- Product catalog.
- Published reviews.
- Rental conditions.
- Contact actions.

Public business pages must have SEO-friendly URLs.

Private verification documents and personal information must never appear on public profiles.

---

## 8. Authentication and account management

Implement secure authentication using a mature, well-maintained authentication solution.

Required functionality:

- Customer registration.
- Professional registration.
- Email verification.
- Login.
- Logout.
- Password recovery.
- Secure session management.
- Account settings.
- Account deletion requests.
- Session invalidation after suspension or sensitive security events.

Evaluate whether Google authentication is appropriate for V1.

Do not build a custom authentication system unnecessarily.

Do not store plaintext passwords.

Do not expose authentication secrets or privileged credentials to the browser.

Sensitive actions must require appropriate reauthentication.

Use generic authentication error messages where necessary to prevent account enumeration.

Implement abuse protection for authentication endpoints.

---

## 9. Professional onboarding and verification

Design a professional onboarding workflow with the following lifecycle:

Draft → Submitted → Under review → Approved / Rejected → Suspended when necessary.

Collect only information that is necessary for business verification and operation.

Potential information includes:

- Business name.
- Contact person.
- Professional email.
- Phone number.
- City.
- Business address.
- Business description.
- Rental categories.
- Relevant business registration information when applicable.

Do not automatically require sensitive documents without establishing their necessity.

If verification documents are collected:

- Store them privately.
- Restrict access to authorized administrators.
- Use short-lived authorized access.
- Define retention and deletion policies.
- Prevent public exposure.

Professionals may prepare their profiles and draft listings before approval.

They must not publish public listings until approved.

Rejected professionals should receive an appropriate explanation and be able to resubmit when permitted.

---

## 10. Professional dashboard

Create a dedicated professional dashboard.

The dashboard must be optimized for small Moroccan rental businesses, including users with limited technical experience.

### 10.1 Overview

Display meaningful metrics based on actual data:

- Active products.
- Pending rental requests.
- Upcoming reservations.
- Active rentals.
- Unavailable products.
- Product views.
- Customer inquiries.
- Response rate.
- Confirmed reservations.

Do not invent analytics.

When data is unavailable, display meaningful empty states.

### 10.2 Product management

Professionals must be able to:

- Create product listings.
- Edit listings.
- Save drafts.
- Submit listings for publication.
- Publish approved listings.
- Unpublish listings.
- Archive listings.
- Upload and reorder photographs.
- Configure product attributes.
- Configure rental conditions.
- Manage pricing.
- Manage stock quantities.

Define an explicit product lifecycle.

Prevent deletion from corrupting existing reservation history.

Historical records should preserve relevant product and pricing information.

### 10.3 Pricing management

Support:

- Hourly prices.
- Daily prices.
- Weekly prices.
- Quote-based pricing.

Allow a product to support multiple pricing units when appropriate.

Use precise monetary representations.

Do not use floating-point arithmetic for financial amounts.

Clearly define how estimated rental totals are calculated.

For custom quotes, the professional must explicitly specify the offered price and applicable conditions.

### 10.4 Inventory management

Support quantity-based rental inventory.

For example, a business may own:

- 100 event chairs.
- 20 tables.
- 3 cameras.
- 1 professional lighting system.

Availability must depend on:

- Total rentable quantity.
- Requested rental interval.
- Confirmed overlapping reservations.
- External reservations.
- Maintenance or manually blocked periods.
- Unavailable or damaged inventory.

The system must prevent overbooking.

Availability checks and reservation confirmation must be concurrency-safe and enforced at the database or transactional service layer.

Do not rely solely on frontend validation.

Propose an appropriate strategy for:

- Date and time intervals.
- Overlapping reservations.
- Quantity-based stock allocation.
- Cancellation.
- Reservation modifications.
- Time zones.
- Temporary stock holds, if justified.

Use Africa/Casablanca for relevant local time display and correctly handle Moroccan time-zone changes.

### 10.5 Calendar and reservation management

Provide calendar and list views.

Professionals should be able to:

- View upcoming rentals.
- View ongoing rentals.
- View completed rentals.
- Block unavailable periods.
- Record external reservations.
- Confirm eligible reservations.
- Cancel reservations according to defined rules.
- Record collection or delivery status where relevant.
- Record the return of rented products.

External reservations must affect stock availability without exposing unrelated external customer information publicly.

---

## 11. Rental requests, quotes, and reservations

Design rental requests, quotes, and reservations as distinct business concepts.

### 11.1 Customer rental request

A customer can submit a request containing:

- Selected product.
- Requested quantity.
- Start date and time.
- End date and time.
- Optional delivery or collection preference.
- Optional message.

Validate all information on the server.

A request must not automatically be treated as a confirmed reservation.

### 11.2 Professional response

The professional can:

- Accept the request when available.
- Reject the request.
- Request additional information.
- Propose alternative dates.
- Propose a different quantity.
- Send a custom quote.

### 11.3 Quotes

A quote should contain:

- Relevant products and quantities.
- Rental period.
- Offered rental price.
- Additional costs where applicable.
- Conditions.
- Expiration date.

Customers must be able to accept or decline valid quotes.

Define whether and when quote acceptance creates a confirmed reservation.

Any confirmation must recheck stock availability atomically.

### 11.4 Reservation lifecycle

Propose and document a formal state machine covering relevant states such as:

- Pending.
- Awaiting customer response.
- Confirmed.
- In progress.
- Completed.
- Cancelled.
- Rejected.
- Expired.

Separate request, quote, and reservation states where necessary.

Define:

- Allowed transitions.
- Who can perform each transition.
- Required validation.
- Inventory impact.
- Notification behavior.
- Audit requirements.

Invalid transitions must be rejected server-side.

No online payment processing is included in V1.

The platform must clearly communicate that payment, deposit, delivery, and physical rental fulfillment are handled directly by the rental business.

---

## 12. Internal messaging

Implement a secure internal messaging system between customers and professionals.

Required functionality:

- Conversation list.
- Conversation history.
- Unread message indicators.
- Message timestamps.
- Association with rental requests or reservations where appropriate.
- Notifications.
- Reporting and abuse protection.

Only authorized conversation participants may access messages.

Conversation identifiers must never be sufficient to grant access.

Messages must be safely rendered as untrusted user-generated content.

Implement appropriate rate limiting and spam protection.

Real-time messaging may be used if it is reliable and compatible with the infrastructure budget.

Otherwise, use a simpler maintainable approach.

Do not introduce unnecessary messaging infrastructure.

Avoid file attachments in the initial implementation unless their security and storage requirements are explicitly justified.

Define message retention and account deletion behavior.

Administrators must not have unrestricted casual access to private conversations. Any exceptional moderation access must be justified, restricted, and audited.

---

## 13. Reviews and ratings

Implement trustworthy customer reviews.

Requirements:

- Only eligible customers with completed platform-recorded reservations may submit verified rental reviews.
- Prevent duplicate reviews for the same eligible rental.
- Prevent businesses from reviewing themselves.
- Support rating and written feedback.
- Allow businesses to respond publicly.
- Allow users to report inappropriate reviews.
- Support administrative moderation.
- Maintain moderation audit history.

Do not allow businesses to remove legitimate negative reviews.

Calculate rating aggregates from eligible published reviews.

Clearly distinguish businesses without reviews from businesses with poor ratings.

---

## 14. Favorites and customer dashboard

Provide a dedicated customer area containing:

- Personal profile.
- Favorite products.
- Rental requests.
- Quotes.
- Reservations.
- Conversations.
- Review eligibility.
- Notification preferences.
- Account and privacy settings.

Handle archived products and suspended businesses gracefully.

Do not expose historical private information to unauthorized users.

---

## 15. Subscription and monetization architecture

Just Rent It will be free at launch.

However, the architecture must support future subscription monetization.

Design a maintainable foundation for:

- Subscription plans.
- Plan features.
- Business subscription status.
- Trial periods.
- Subscription start and end dates.
- Future usage limits.
- Future premium visibility.
- Future billing provider integration.

Do not integrate a payment gateway in V1.

Do not create fake payment workflows.

Do not display misleading subscription prices or charge users.

Commercial subscription activation must be controlled through a secure server-side feature configuration.

Administrators should be able to manage plan definitions and subscription statuses.

Avoid overengineering a complete billing engine before monetization is validated.

---

## 16. Administration dashboard

Create a dedicated, secure administrative interface.

Required modules:

### Business management

- Pending applications.
- Verification review.
- Approval and rejection.
- Suspension and reactivation.
- Verification history.

### Product moderation

- Listing review.
- Approval and rejection.
- Unpublishing inappropriate content.
- Reviewing reported products.
- Moderation history.

### User management

- User search.
- Account status.
- Suspension and reactivation.
- Appropriate privacy controls.

### Category and location management

- Categories.
- Subcategories.
- Category attributes.
- Moroccan cities.
- Active and inactive locations.

### Reports and moderation

- Reported products.
- Reported businesses.
- Reported reviews.
- Reported conversations where applicable.
- Resolution status.
- Moderator notes.

### Subscription management

- Plan definitions.
- Business subscription status.
- Future monetization controls.

### Platform analytics

Use actual database events and records to calculate:

- Registered customers.
- Registered businesses.
- Approved businesses.
- Published products.
- Rental requests.
- Confirmed reservations.
- Active users where measurable.
- Geographic distribution.
- Category distribution.
- Conversion indicators where measurable.

Clearly define each metric.

### Audit logs

Record sensitive administrative actions, including:

- Actor.
- Action.
- Target entity.
- Timestamp.
- Relevant changes.
- Reason when appropriate.

Protect audit logs against unauthorized modification and deletion.

Do not include passwords, access tokens, private message contents, or unnecessary sensitive data in logs.

---

## 17. Brand identity and art direction

Create an original visual identity for Just Rent It.

The historical brand used a circular symbol and a combination of teal, green, and orange.

Use this historical identity as inspiration, not as a mandatory final palette.

Modernize the logo, typography, colors, and visual system.

The brand should communicate:

- Trust.
- Accessibility.
- Practicality.
- Professionalism.
- Modernity.
- Local relevance.
- Responsible consumption.

The platform should feel like a carefully designed commercial product, not an AI-generated website template.

### Design principles

- Premium but accessible.
- Distinctive but not unnecessarily decorative.
- Clean visual hierarchy.
- Product photography as a central element.
- Excellent search experience.
- Clear calls to action.
- Consistent spacing and typography.
- Strong mobile usability.
- Efficient professional dashboards.

### Avoid

- Generic purple and blue gradients.
- Excessive glassmorphism.
- Excessive rounded cards.
- Unnecessary animations.
- Generic AI-generated marketing language.
- Emoji-based interface icons.
- Decorative elements that reduce usability.
- Copying another marketplace's visual identity.
- Inconsistent component styling.
- Excessive whitespace that reduces product discovery efficiency.

### Design system

Define:

- Brand colors.
- Semantic colors.
- Typography.
- Arabic-compatible typography.
- Spacing scale.
- Grid system.
- Border radius.
- Shadows.
- Iconography.
- Buttons.
- Inputs.
- Selectors.
- Search components.
- Product cards.
- Navigation.
- Tables.
- Dialogs.
- Notifications.
- Empty states.
- Loading states.
- Error states.
- Disabled states.
- Focus states.

Use reusable design tokens and components.

Propose three distinct visual directions before finalizing the brand identity.

For each direction, explain the concept, palette, typography, and relevance to Just Rent It.

Wait for my approval before finalizing the visual direction.

---

## 18. Internationalization and localization

Support three languages from the beginning:

- French: fr
- Arabic: ar
- English: en

French should be the initial default language unless we decide otherwise.

Implement proper internationalization architecture.

Requirements:

- No hardcoded interface text scattered throughout components.
- Translation dictionaries or another maintainable localization mechanism.
- Localized navigation.
- Localized validation errors.
- Localized authentication pages.
- Localized notifications.
- Localized SEO metadata.
- Locale-aware dates and numbers.
- Moroccan dirham formatting.
- Arabic RTL support.
- Language persistence.
- Language-aware routing where appropriate.

Arabic support must include complete layout adaptation, not merely translated text.

Test Arabic typography, navigation, forms, tables, icons, dialogs, calendars, and mobile layouts.

Distinguish interface translations from user-generated content.

Do not silently translate professional listings or customer messages without an explicit product decision.

---

## 19. Responsive design and accessibility

The entire platform must be mobile-first.

Support:

- Small mobile screens.
- Standard mobile screens.
- Tablets.
- Laptops.
- Desktop screens.

Ensure all important workflows are usable on mobile devices.

Target WCAG 2.2 AA accessibility where applicable.

Include:

- Semantic HTML.
- Keyboard navigation.
- Visible focus indicators.
- Appropriate color contrast.
- Accessible forms.
- Accessible error messages.
- Accessible dialogs.
- Meaningful alternative text.
- Screen-reader support.
- Reduced-motion preferences.

Do not rely exclusively on color to communicate status.

Test real user flows across different screen sizes and languages.

---

## 20. Technical architecture

You are responsible for proposing the most appropriate architecture.

Do not automatically select a technology stack simply because it is popular.

Compare two or three realistic architecture options.

Evaluate them according to:

- Security.
- Development speed.
- Maintainability.
- Scalability.
- Hosting cost.
- Database integrity.
- SEO.
- Internationalization.
- Image management.
- Authentication.
- Real-time messaging.
- Developer experience.
- Vendor lock-in.
- Operational complexity.
- Migration possibilities.

The initial recurring infrastructure budget is approximately 100–300 MAD per month.

Provide a realistic monthly cost estimate covering:

- Application hosting.
- Database.
- Authentication.
- Image storage.
- Bandwidth.
- Transactional email.
- Messaging infrastructure if required.
- Monitoring.
- Backups.
- Domain costs, shown separately or annualized.

Distinguish free-tier limitations from sustainable production capacity.

Do not assume that free-tier services are suitable for commercial production without checking their current terms, quotas, and limitations.

Prefer a modular monolith or another comparably simple architecture unless a more complex approach is clearly justified.

Avoid premature microservices, Kubernetes, unnecessary distributed systems, and expensive infrastructure.

Prefer mature, supported technologies with strong documentation.

Use stable, compatible dependency versions.

Document the selected architecture and rejected alternatives.

Wait for my approval before committing to the technology stack.

---

## 21. Database architecture

Design a relational data model or justify any alternative.

Identify the necessary entities, potentially including:

- Users.
- Profiles.
- Businesses.
- Business memberships.
- Business verification records.
- Cities.
- Categories.
- Category attributes.
- Products.
- Product attributes.
- Product images.
- Product pricing.
- Inventory.
- Availability blocks.
- Rental requests.
- Quotes.
- Quote items.
- Reservations.
- Reservation items.
- Conversations.
- Conversation participants.
- Messages.
- Favorites.
- Reviews.
- Reports.
- Notifications.
- Subscription plans.
- Business subscriptions.
- Analytics events.
- Administrative audit logs.

This list is indicative, not a mandatory database schema.

Avoid unnecessary tables while preserving proper domain separation.

Define:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Indexes.
- Ownership relationships.
- Tenant isolation.
- Deletion behavior.
- Historical record preservation.
- Transaction boundaries.
- Concurrency controls.
- Data retention.

Use database migrations.

Never make undocumented manual production schema changes.

Provide an entity-relationship diagram and explain critical relationships.

Include authorization policies in the database where supported.

---

## 22. Security requirements

Security is a core product requirement, not a final development task.

Use OWASP guidance and secure-by-design principles.

### 22.1 Threat modeling

Before implementation, identify realistic threats involving:

- Unauthorized account access.
- Privilege escalation.
- Cross-business data exposure.
- Insecure direct object references.
- Broken object-level authorization.
- SQL injection.
- Cross-site scripting.
- Cross-site request forgery.
- Malicious file uploads.
- Server-side request forgery.
- Spam and automated abuse.
- Credential stuffing.
- Session theft.
- Information leakage.
- Administrative account compromise.
- Reservation manipulation.
- Inventory race conditions.
- Unauthorized review manipulation.
- Sensitive data exposure.

Document the relevant attack surfaces and proposed mitigations.

### 22.2 Authorization

Enforce authorization server-side for every sensitive operation.

Where supported, enforce database-level authorization and row-level security as defense in depth.

Never trust:

- Client-provided user identifiers.
- Client-provided business identifiers.
- Client-provided roles.
- Client-provided ownership claims.
- Client-provided prices.
- Client-provided reservation statuses.

Verify permissions using authenticated identity and authoritative server-side data.

Apply least privilege and deny-by-default policies.

Test authorization using multiple customers and multiple businesses.

### 22.3 Input validation

Validate all untrusted input at the appropriate server boundary.

Use structured validation schemas.

Apply:

- Type validation.
- Length limits.
- Numeric constraints.
- Date validation.
- Allowed values.
- Business rules.
- Safe output encoding.

Frontend validation is for user experience, not a security boundary.

### 22.4 API security

Implement appropriate:

- Authentication.
- Authorization.
- Rate limiting.
- Request size limits.
- Safe error responses.
- CORS configuration where relevant.
- CSRF protection where relevant.
- Pagination limits.
- Abuse detection.
- Idempotency for sensitive repeated operations.

Do not expose internal stack traces or infrastructure details in production.

### 22.5 File upload security

For product photographs and business documents:

- Restrict allowed file types.
- Verify actual file content.
- Enforce file size limits.
- Enforce image dimension limits.
- Generate safe storage identifiers.
- Prevent executable uploads.
- Prevent path traversal.
- Remove unnecessary image metadata where appropriate.
- Optimize public images.
- Separate public images from private documents.
- Apply storage authorization policies.
- Use signed URLs for private files where appropriate.

Do not trust file extensions alone.

Avoid accepting SVG uploads from untrusted users unless safely processed.

### 22.6 Secrets management

- Store secrets in environment variables or an appropriate secret manager.
- Never commit real secrets.
- Never expose privileged database keys to the browser.
- Provide a safe .env.example.
- Separate development, staging, and production credentials.
- Enable secret scanning.
- Document secret rotation procedures.

### 22.7 Infrastructure security

Configure appropriate:

- HTTPS.
- Secure cookies.
- Content Security Policy.
- Security response headers.
- Dependency vulnerability scanning.
- Restricted administrative access.
- Backup and restoration procedures.
- Production monitoring.
- Secure deployment configuration.

Do not disable security controls merely to make a feature work.

### 22.8 Security testing

Create automated tests covering:

- Unauthorized resource access.
- Cross-business isolation.
- Customer-to-customer data isolation.
- Role escalation attempts.
- Invalid reservation transitions.
- Concurrent stock allocation.
- Unauthorized message access.
- Invalid file uploads.
- Suspended account restrictions.
- Administrative access restrictions.

Do not claim that the application is secure simply because tests pass.

Document residual risks and required pre-launch security review.

---

## 23. Privacy and legal considerations

The platform operates in Morocco.

Identify applicable requirements relating to Moroccan Law 09-08 on personal data protection and relevant CNDP procedures.

Pay particular attention to:

- Personal data collection.
- Data minimization.
- Data retention.
- User rights.
- Account deletion.
- Privacy notices.
- International data hosting and transfers.
- Third-party processors.
- Verification documents.
- Analytics and cookies.
- Private communications.

Prepare draft structures for:

- Privacy policy.
- Terms of service.
- Professional rental business terms.
- Acceptable use policy.
- Cookie policy where applicable.
- Reporting and dispute procedures.

Clearly distinguish the platform's role from the rental business's responsibility.

Do not claim that generated legal documents guarantee legal compliance.

Flag matters requiring review by a qualified Moroccan legal professional.

Do not publish the platform before essential privacy and legal requirements have been reviewed.

---

## 24. SEO and discoverability

Organic search is a major acquisition channel for Just Rent It.

SEO must be considered from the architecture stage.

Implement:

- Search-engine-friendly rendering.
- Semantic page structure.
- Localized metadata.
- Canonical URLs.
- Appropriate hreflang configuration.
- XML sitemaps.
- Robots configuration.
- Open Graph metadata.
- Social sharing metadata.
- Structured data where applicable.
- SEO-friendly product URLs.
- SEO-friendly business URLs.
- Category landing pages.
- City and category landing pages where sufficient genuine content exists.

Avoid indexing:

- Private dashboards.
- Authentication-related private pages.
- Internal messages.
- Administrative pages.
- Sensitive documents.
- Empty or low-quality generated landing pages.
- Uncontrolled combinations of search filters.

Do not create thousands of artificial SEO pages without meaningful content.

Use only structured data that accurately represents visible content.

---

## 25. Performance requirements

Design for users with mobile devices and potentially limited internet connectivity.

Implement:

- Optimized responsive images.
- Lazy loading where appropriate.
- Efficient database queries.
- Proper database indexes.
- Pagination.
- Appropriate caching.
- Minimal unnecessary client-side JavaScript.
- Code splitting.
- Efficient font loading.
- Prevention of N+1 queries.
- Appropriate loading and skeleton states.

Never cache private data in a way that exposes it to other users.

Target good Core Web Vitals under realistic mobile conditions:

- LCP at or below 2.5 seconds.
- INP at or below 200 milliseconds.
- CLS at or below 0.1.

These are performance targets, not guarantees.

Measure actual performance and document limitations.

---

## 26. Notifications and analytics

Implement a practical notification system.

Relevant events include:

- Email verification.
- Professional approval or rejection.
- New rental request.
- New quote.
- Quote acceptance or rejection.
- Reservation confirmation.
- Reservation cancellation.
- New message.
- Upcoming reservation.
- Review eligibility.

Support in-app notifications and essential transactional emails.

Avoid paid SMS or expensive notification services unless explicitly approved.

Implement notification preferences and appropriate deduplication.

For analytics, define a privacy-conscious event model.

Relevant events may include:

- Product views.
- Search activity.
- Favorite actions.
- Rental requests.
- Quote requests.
- WhatsApp contact clicks.
- Telephone contact clicks.
- Confirmed reservations.

A contact click must not be counted as a completed rental.

Avoid collecting unnecessary personal data.

---

## 27. Code quality and maintainability

Follow professional software engineering practices.

Requirements:

- Clear project structure.
- Separation of responsibilities.
- Strong typing where supported.
- Reusable components.
- Consistent naming conventions.
- Centralized business rules.
- Centralized validation.
- Maintainable authorization logic.
- Explicit error handling.
- Appropriate logging.
- Minimal unnecessary dependencies.
- Formatting and linting.
- Reproducible development environment.
- Database migrations.
- Automated tests.
- Continuous integration.

Avoid:

- Large monolithic components.
- Duplicated business logic.
- Unnecessary abstractions.
- Hardcoded secrets.
- Unexplained magic values.
- Dead code.
- Temporary security bypasses.
- Fake APIs.
- Fake buttons.
- Silent errors.
- Excessive comments explaining obvious code.

Write comments when they explain important architectural decisions, security constraints, or non-obvious business rules.

---

## 28. Testing strategy

Establish a testing strategy before implementing major features.

Include:

### Unit tests

- Pricing calculations.
- Date interval validation.
- Inventory availability.
- Reservation state transitions.
- Validation rules.
- Permission helpers.

### Integration tests

- Authentication.
- Database access.
- Authorization policies.
- Business verification.
- Product publication.
- Rental requests.
- Quotes.
- Reservations.
- Messaging.
- Reviews.

### End-to-end tests

Cover realistic user journeys:

1. Customer registration and verification.
2. Professional registration and administrative approval.
3. Professional product publication.
4. Guest product discovery.
5. Customer rental request.
6. Professional quote submission.
7. Customer acceptance.
8. Reservation confirmation.
9. Stock availability update.
10. Rental completion.
11. Verified review submission.
12. Reporting and administrative moderation.

### Security and concurrency tests

Include adversarial authorization tests and simultaneous reservation attempts.

### UI tests

Test:

- Mobile layouts.
- Desktop layouts.
- French.
- Arabic RTL.
- English.
- Accessibility.
- Loading states.
- Empty states.
- Error states.

Do not mark a feature as complete until its relevant tests pass.

---

## 29. Development data

Create realistic development and testing fixtures when necessary.

Use clearly fictional businesses, users, and products.

Development fixtures must be isolated from production.

Never:

- Publish fictional businesses as real partners.
- Generate fake customer reviews for production.
- Invent commercial traction.
- Use real personal data without authorization.
- Automatically seed demonstration content into production.

The production platform must be capable of launching with an empty database and meaningful empty states.

---

## 30. Repository and documentation

Create and maintain the following files or equivalent clearly organized documentation:

- CLAUDE.md
- README.md
- .env.example
- docs/PRODUCT.md
- docs/ARCHITECTURE.md
- docs/DATABASE.md
- docs/DESIGN_SYSTEM.md
- docs/SECURITY.md
- docs/THREAT_MODEL.md
- docs/ROADMAP.md
- docs/TESTING.md
- docs/DEPLOYMENT.md
- docs/DECISIONS.md
- docs/CHANGELOG.md

CLAUDE.md should contain concise persistent development instructions.

Detailed specifications should live in the appropriate documentation files rather than making CLAUDE.md unnecessarily large.

Maintain architectural decision records for important choices.

Maintain a roadmap containing:

- Planned features.
- Current implementation status.
- Completed work.
- Remaining work.
- Known bugs.
- Security concerns.
- Technical debt.
- Blockers.

At the beginning of a new development session, read the relevant documentation before modifying the project.

Keep documentation synchronized with the actual implementation.

---

## 31. Deployment and operations

Prepare the platform for real production deployment.

Requirements:

- Separate local development and production environments.
- A staging or preview environment where practical.
- Automated linting, type checking, tests, and build verification.
- Safe database migrations.
- Secure environment configuration.
- HTTPS.
- Domain configuration.
- Transactional email configuration.
- Production error monitoring.
- Basic uptime monitoring.
- Backup strategy.
- Tested restoration procedure.
- Rollback procedure.
- Operational documentation.

Estimate realistic infrastructure costs at different usage levels.

Identify the thresholds at which the initial budget will no longer be sufficient.

Never deploy publicly, purchase services, activate paid subscriptions, or perform irreversible production operations without my explicit approval.

---

## 32. Development roadmap

Propose a phased implementation plan with dependencies, acceptance criteria, and estimated complexity.

A possible roadmap is:

Phase 0 — Product clarification, architecture, and design direction.

Phase 1 — Project foundation, design system, internationalization, database foundation, and development environment.

Phase 2 — Authentication, account management, authorization, professional onboarding, and administrative verification.

Phase 3 — Business storefronts, product management, categories, cities, and image management.

Phase 4 — Public marketplace, search, filtering, product pages, and SEO foundation.

Phase 5 — Inventory, availability, rental requests, quotes, and reservation management.

Phase 6 — Messaging, notifications, favorites, customer dashboard, and reviews.

Phase 7 — Professional analytics, administration, reports, audit logs, and subscription foundations.

Phase 8 — Integration testing, security testing, accessibility, performance optimization, and bug fixing.

Phase 9 — Production readiness review, legal review, deployment preparation, and controlled launch.

You may propose a better sequence, but justify it.

The complete V1 scope remains the target. However, distinguish launch-critical functionality from functionality that can be activated progressively.

Do not silently remove requested features.

Do not attempt to implement the entire platform in one session.

---

## 33. Working methodology

Follow these rules throughout development:

1. Understand the requirement before coding.
2. Inspect the existing repository before modifying files.
3. Explain important decisions in French.
4. Identify dependencies and risks.
5. Propose a focused implementation plan.
6. Implement one coherent milestone at a time.
7. Run relevant tests, linting, type checks, and build checks.
8. Inspect and fix errors.
9. Update relevant documentation.
10. Report the actual implementation status.
11. Ask for approval before starting the next major milestone.

Do not ask me to approve every minor implementation detail.

Make reasonable engineering decisions autonomously within the validated architecture.

Ask for clarification when a decision affects:

- Product scope.
- Business model.
- Security.
- Privacy.
- Significant infrastructure cost.
- User experience.
- Irreversible operations.
- Major architectural direction.

Never hide blockers.

Never claim to have implemented or tested something that you have not actually implemented or tested.

If you cannot execute a test, explicitly explain why.

Do not introduce paid services without approval.

Do not overwrite unrelated work.

Do not perform destructive Git operations.

Use small, coherent changes that are easy to review.

---

## 34. Definition of done

A feature is considered complete only when:

- Its functional requirements are implemented.
- Its interface is usable and consistent.
- Server-side validation exists.
- Authorization is correctly enforced.
- Relevant database constraints exist.
- Loading, empty, and error states are handled.
- Relevant translations are complete.
- Arabic RTL behavior is correct.
- Mobile behavior is verified.
- Relevant accessibility requirements are addressed.
- Automated tests exist and pass where executable.
- No known critical security issue remains.
- Documentation is updated.

A visually attractive page with non-functional buttons is not a completed feature.

A working happy path without authorization and error handling is not a completed feature.

---

## 35. Initial assignment — Start here

For your first response, do NOT write application code, install dependencies, or scaffold the application.

First, inspect the current workspace in read-only mode.

Then present the following in French:

### A. Product understanding

Explain your understanding of Just Rent It, its business model, target users, and the intended V1.

Identify any important ambiguity or inconsistency in the requirements.

### B. Product critique

Evaluate the proposed scope.

Identify:

- Potentially unnecessary complexity.
- Missing essential requirements.
- Operational challenges.
- Security-sensitive functionality.
- Launch-critical features.
- Features that could be activated progressively.

Do not silently change the scope.

### C. Architecture comparison

Compare two or three realistic technology stacks.

Include a comparison table covering:

- Development complexity.
- Security.
- SEO.
- Scalability.
- Maintenance.
- Hosting costs.
- Authentication.
- Database.
- Messaging.
- Internationalization.

Recommend one architecture and justify it.

Verify current service pricing, commercial-use restrictions, and free-tier limitations when reliable documentation is accessible. Clearly identify anything you cannot verify.

### D. Proposed system architecture

Present a high-level architecture diagram.

Explain the major application modules, their responsibilities, and their interactions.

### E. Database proposal

Present an initial conceptual data model and entity-relationship diagram.

Explain how you will prevent cross-business data exposure and concurrent overbooking.

### F. Design direction

Propose three original visual identities for Just Rent It.

For each, provide:

- Creative concept.
- Brand palette with hexadecimal values.
- Typography.
- Logo direction.
- Interface characteristics.
- Advantages and potential weaknesses.

Explain which direction you recommend.

### G. Implementation roadmap

Provide a realistic phased roadmap.

For each phase, include:

- Objective.
- Main deliverables.
- Dependencies.
- Acceptance criteria.
- Main risks.

### H. Infrastructure budget

Provide a realistic monthly cost estimate in MAD.

Explain what can be supported within the 100–300 MAD monthly budget and what may require additional expenditure as usage increases.

### I. Security and legal readiness

Identify the main security risks and Moroccan privacy or legal considerations requiring early decisions.

### J. Essential questions

Ask only the remaining questions that materially affect the project.

Do not repeat questions that have already been answered in this prompt.

### K. Approval checkpoint

Finish by summarizing the decisions that require my approval before implementation.

Wait for my explicit approval.

Once approved, create the project documentation, initialize the repository structure, and begin the first validated development phase.

Remember: we are building a real Moroccan rental marketplace intended for commercial production, not a demonstration website.

Quality, security, usability, and long-term maintainability are mandatory.

Begin with the initial assignment.
:::