# EP REST API

Base url (qa env): `https://qa.energyprint.com/v0`

## Product Vision

This is a JSON REST API for the EnergyPrint database. It aims to do two things:

- Provides streamlined customer access to their real-time utility data collected by EP
- Powers core functionality in the EP-Management React App

It accomplishes these using Express (REST framework), and a MYSQL framework called [knex](https://knexjs.org). If you're building new db functionality here, open the knex docs in a new window. They're pretty good.

Traditionally, an API is a pull system first, but we have a need for push deliveries to K2A. An automated webhook solution will be necessary as our management product matures.

### App structure overview (skip this if you're familiar with express/knex)

While node actually runs `index.js`, you'll find most of the guts of the app at a high level in `server.js`. We have two files that power a RESTful resource. 

- Models (These contain all the knex.js database SQL-building logic)
- Routers (These specify a URL match, how to respond to the user)

Additionally you'll find `middleware` - These are helper functions that validate (and sometimes mutate) requests before they hit an endpoint. (This could be user validation, token decoding, grabbing the user's geocoding data, whatever)


## Authorization

### A valid api key as an `Authorization` header is required for _ALL_ resources. Resources are made available on a per-company level.

| Request Type | Endpoint                    | Description                |
|:------------:|:---------------------------:|:--------------------------:|
| POST         | /auth/login               | Receives creds, if valid returns company's api key |

* A __POST__ request to `/auth` should send a body formatted as follows;

```
{
  "username": "my-username",
  "password": "foxmulder"
}
```

If authentication succeeds, the API will respond with a jwt for the user, including their person_id and company_id.

### Resource: Demo Data Delivery

| Request Type | Endpoint                    | Description                |
|:------------:|:---------------------------:|:--------------------------:|
| GET          | /demo                      | Returns all delivered data |
| GET          | /demo/:id                   | Gets properties data, filtered by query params |


### GET List all properties - /demo

* A __GET__ request to `/demo` returns metadata for all company properties.

### GET One Entry - /demo/:id

* A __GET__ request to `/demo/:id` returns a properties data deliveries - accepts optional query string or request body parameters and returns matching rows.

```
{
    "kbtus": "<110000",
    "usage_cost": ">4000",
    "bill_start_date": ">2010-05-03",
    "Primary Use": "OFFICE"
}
```

Generates 
```
SELECT * FROM table WHERE kbuts < 110000 and usage_cost > 4000 and bill_start_date > "2010-05-03T00:00:00.000Z" and `Primary Use` = "Office"
```
and returns all matching records as an array of JSON objects. 

#### Response Format Example

```
{
    "ep_bill_group_id": "151721-220fa7d4-407b-11e5-85cf-bc764e04355d",
    "utility_account_meter_id": 14357,
    "property_id": 1426,
    "property_name": "Demo Property 1",
    "sq_ft": 32844,
    "property_status": "Active",
    "heating_balance_point": 65,
    "cooling_balance_point": 65,
    "tax_id": "",
    "street1": "123 Business Way",
    "street2": "",
    "city": "Philadelphia",
    "state": "PA",
    "zip_code": "19107",
    "latitude": "39.95318594161765",
    "longitude": "-75.16509926661547",
    "country": "US",
    "Primary Construction Type": "BRICK_MORTAR",
    "Primary Use": "OFFICE",
    "year_built": 1997,
    "Utility": "PECO",
    "Energy Type": "Electric",
    "Measurement Unit": "kWh",
    "acct_num": "76000-21000",
    "association_type": "STANDARD",
    "meter_num": "016000001",
    "customer_acct_num": "",
    "customer_meter_id": "",
    "customer_meter_num": "",
    "Account Meter Status": "Active",
    "bill_start_date": "2010-05-04T00:00:00.000Z",
    "bill_end_date": "2010-06-02T00:00:00.000Z",
    "bill_invoice_date": "2010-06-03T00:00:00.000Z",
    "usage_amount": 32160,
    "demand_amount": 94.5,
    "kbtus": 109729.92,
    "lbs_co2": 40521.6,
    "usage_cost": 4663.01,
    "demand_cost": null,
    "tax_cost": null,
    "other_applied_cost": null,
    "other_unapplied_cost": null,
    "interim_rate_cost": null,
    "service_cost": null,
    "total_invoice_cost": 4663.01,
    "EnergyStar Score Month Captured": "2020-11-01T00:00:00.000Z",
    "EnergyStar Score": 72
  }
```

### TODO: Document resources
- [] Payments
- [] Properties



## Installation

#### Nginx config:
Add this block to our usual nginx server block to forward traffic to the node server. Remember to change the port if you aren't using 5000.
```
location /v1/ {                                                                                     
     proxy_set_header X-Real-IP $remote_addr;
     proxy_set_header Host      $http_host;
     proxy_pass       http://127.0.0.1:5000/;                                                             
}
```

#### Running the server
Uses *Node 12* and the corresponding npm. Look up instructions for installing nvm, then `nvm install v12 && nvm use v12`
```
git clone http://github.com/Energyprint/ep-api-v1
cd ep-api-v1
nano .env
```
Set up environment variables in the .env file. Here's an example for development:
```
MYSQL_USER=root
MYSQL_PASSWORD=password
S3_ACCESS_KEY_ID=S3_KEY_HERE
S3_SECRET_KEY=S3_SECRET_HERE
NODE_ENV=development
RAILS_URL=http://33.33.33.10/api
S3_BUCKET_NAME=energyprint-dev

```
You're pretty much done. Install dependencies and launch the server.
```
npm i
npm start
```

This uses a table from the rails db that's not yet part of prod. You can find the appropriate rails db migrations in `rails/migrate`
