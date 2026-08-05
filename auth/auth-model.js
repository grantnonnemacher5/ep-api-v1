const db = require('../data/db-config')

const SiB = require("../jobs/sendinblue/sendinblue")

const ADMIN_ID = 5964;
const {getNewSalt, hashPass, generateToken} = require("./auth-helpers");
const axios = require('axios');
const ADMIN_CREDS = {person_id: 5737, company_id: 11}
const PropertyGroup = require("../property-groups/property-group-utils");


module.exports = {
    fetchKey,
    findById,
    create,
    findBy,
    findByEmail
}

function findById(id) {
    return findBy({id})
}

async function create(newUser) {
    const dateParams = {updated_at: new Date(), created_at: new Date()}
    const userIds = []
    try {
        const {
            crypted_password, 
            password_salt, 
            email, 
            attached_users} = newUser;
        
        const companyPropertyGroupId = await db("property_groups").insert({
            ...dateParams,
            name: newUser.company_name,
            type: "CompanyPropertyGroup",
            status: "Active"
        })

        const personPropertyGroupId = await db("property_groups").insert({
            ...dateParams,
            name: `My Portfolio`,
            type: "PersonPropertyGroup",
            status: "Active"
        })

        await PropertyGroup.associateGroups(personPropertyGroupId, companyPropertyGroupId)

        const companyId = await db("companies").insert({...dateParams, 
                                                    name: newUser.company_name.trim() || `${newUser.full_name}`, 
                                                    customer_type: "LI", 
                                                    crm_id: ADMIN_ID,
                                                    property_group_id: companyPropertyGroupId,
                                                    self_onboarded: true
                                                })

        const [userId] = await db('users').insert({
            ...dateParams,
            crypted_password,
            password_salt,
            email,
            force_password_reset: 0,
            email_confirmed: false,
            login_unused: 0
        })
        const first_name = newUser.full_name.split(" ")[0] || "<blank>";
        const last_name = newUser.full_name.replace(first_name, "").trim() || "<blank>";
        
        userIds.push(userId)
        if (!newUser.isFromInvoiage) {
            try {

                var newContact = {
                    email,
                    listIds: [16],
                    attributes: {
                        "FIRSTNAME": first_name,
                        "LASTNAME": last_name,
                        "COMPANY_NAME": newUser.company_name,
                        "PHONE_1": newUser.phone.replace(/[^\d]/g, "")
                    }
                }
                await SiB.createContact(newContact)
                console.log("Created SiB Contact")
            } catch(e) {
                console.log(e)
                try {
                    let existingContact = (await SiB.getContact(email)).data
                    if (existingContact) {
                        await SiB.updateContact(email, {listIds: [...existingContact.listIds, 16]})
                    }
                    
                } catch (e) {
                    console.log(e)
                }
            }

        }


        await db("people").insert({user_id: userId, 
            ...dateParams,
            first_name,
            last_name,
            salesforce_url: "N/A",
            company_id: companyId,
            user_id: userId,
            email,
            phone: newUser.phone || "",
            enable_onboarding: true,
            property_group_id: personPropertyGroupId,
            license_required: true
        })

        // create attached users

        if (attached_users) {
            for (let i in attached_users) {
                try {
                // users have a full_name and email
                const user = attached_users[i]
                const {full_name, email} = user;
                const first_name = full_name.split(" ")[0] || "<blank>";
                const last_name = full_name.replace(first_name, "").trim() || "<blank>";
                const password_salt = getNewSalt();
                const crypted_password = hashPass(password_salt + password_salt)
                const personPropertyGroupId = await db("property_groups").insert({
                    ...dateParams,
                    name: `My Portfolio`,
                    type: "PersonPropertyGroup",
                    status: "Active"
                })
                const [userId] = await db('users').insert({
                    ...dateParams,
                    force_password_reset: 1,
                    crypted_password,
                    password_salt, 
                    email,
                    email_confirmed: false,
                    login_unused: 'unused'
                })
                userIds.push(userId)
                await db("people").insert({user_id: userId, 
                    ...dateParams,
                    first_name,
                    last_name,
                    enable_onboarding: true,
                    salesforce_url: "N/A",
                    company_id: companyId,
                    user_id: userId,
                    email,
                    property_group_id: personPropertyGroupId,
                    license_required: true
                })

                await PropertyGroup.associateGroups(personPropertyGroupId, companyPropertyGroupId)
                
                } catch (err) {
                    console.log(err)
                }
            }
        }
        

        // post to Rails with array of ids
        axios.post(`${process.env.RAILS_URL}/onboarding/confirm_user_emails`, {user_ids: userIds})
            .then(r => console.log(r))
            .catch(err => console.log(err))

        const [user] = await db("users").where({id: userId})
        user.company_id = companyId[0];

        

        return {user, companyId}
    } catch(err) {
        console.log(err)
    }

}

async function getRoles(user) {
    return db("roles_users as ru") 
        .join("users as u", "ru.user_id", "u.id") 
        .join("roles as r", "ru.role_id", "r.id") 
        .where({'u.id': user.id})
        .distinct("name")
        .pluck("name")
}

async function applyUserTraits(user) { 
    const roles = await getRoles(user)

    user.roles = roles

    const person = await db('people as p').join("companies as c", "c.id", "p.company_id").where({user_id: user.id}).select("p.*", "c.uuid as company_uuid").first()
    const energyPrint = await db("companies as c").where({id: 11}).first();
    user.person_id = person ? person.id : "99999999"
    user.company_id = person ? person.company_id : "99999999"
    user.company_uuid = person ? person.company_uuid : null
    user.name = person ? `${person.first_name} ${person.last_name}` : user.email
    user.os = user.roles.includes("overseas")
    
    if (/ep_(admin|super_admin)/.test(user.roles.join(' '))) {
        user.person_id = ADMIN_CREDS.person_id;
        user.company_id = ADMIN_CREDS.company_id;
        user.company_uuid = energyPrint.uuid;
    }
}

function findByEmail(email) {
    return findBy({email})
}

async function findBy(filter) {
    try {
        const user = await db("users as u").where(filter).first()
        if (!user) return null

        await applyUserTraits(user)

        return user 
    } catch(err) {
        console.log(err)
    }
}

function fetchKey(companyId) {
    return db('companies').where({id: companyId}).select("api_key").first()
}