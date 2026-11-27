class User {
    constructor({ id = null, login, password, email, created = null }) {
        this.id = id;
        this.login = login;
        this.password = password;
        this.email = email;
        this.created = created;
    }
}

module.exports = User;
