// describe("登录", () => {
//   it("账号密码正确时进入首页", () => {
//     cy.visit("/login");
//     cy.env(["ACCOUNT", "PASSWORD"]).then(({ ACCOUNT, PASSWORD }) => {
//       cy.get("[data-cy=account]").type(ACCOUNT);
//       cy.get("[data-cy=password]").type(PASSWORD, { log: false });
//     });
//     cy.get("[data-cy=submit]").click();
//     cy.url().should("include", "/home");
//     cy.contains("欢迎").should("be.visible");
//   });
// });

describe("登录", () => {
  it("知识库首页", () => {
    cy.visit("/");
    // cy.screenshot();
    cy.contains("nav a", "WEB").click();
    cy.contains("h1", "HTML基础").should("be.visible");
  });
});
