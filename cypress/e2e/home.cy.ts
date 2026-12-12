describe("知识库首页", () => {
  it("打开首页并进入 HTML 笔记", () => {
    cy.visit("/");
    cy.title().should("include", "知识体系");
    cy.contains("h1", "知识体系").should("be.visible");
    cy.contains("个人研发笔记").should("be.visible");
    cy.contains("a", "开始阅读").click();
    cy.url().should("include", "/WEB/web");
    cy.contains("h1", "HTML基础").should("be.visible");
    cy.contains("h2", "DOCTYPE的作用是什么？").should("be.visible");
  });
});
