// Update with your config settings.

module.exports = {

  development: {
    client: 'mysql',
    connection: {
      host: '127.0.0.1',
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: `energyprint_development`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
    }

    }
  },
  urjanet_development: {
    client: 'mysql',
    connection: {
      host: '127.0.0.1',
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: `urjanet_development`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
    }

    }
  },
  qa: {
    client: 'mysql',
    connection: {
      host: '127.0.0.1',
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: `energyprint_qa`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
      }

    }
  },
  demo: {
    client: 'mysql',
    connection: {
      host: '127.0.0.1',
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: `energyprint_demo`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
      }

    }
  },
  urjanet_qa: {
    client: 'mysql',
    connection: {
      host: '127.0.0.1',
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: `urjanet_qa`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
    }
// Not sure this is correct
    }
  },
  production: {
    client: "mysql",
    connection: {
      host: process.env.DB_IP,
      user: process.env.MYSQL_USER, // rails
      password: process.env.MYSQL_PASSWORD,
      database: `energyprint_production`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
    }

    },
  },
  dataWarehouse: {
    client: "mysql",
    connection: {
      host: process.env.DATA_WAREHOUSE_IP,
      user: process.env.DW_USER, // rails
      password: process.env.DW_PASSWORD,
      database: `energyprint_production`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
    }

    },
  },
  urjanet_production: {
    client: 'mysql',
    connection: {
      host: process.env.DB_IP,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: `urjanet`,
      typeCast: function(field, next) {
        if (field.type == 'TINY' && field.length == 1) {
            return (field.string() == '1'); // 1 = true, 0 = false
        } 
        return next();
    }
// Not sure this is correct
    }
  },

};
