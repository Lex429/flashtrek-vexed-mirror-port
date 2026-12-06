"""Choose the historical test ship through production Dev controls."""
from pathlib import Path


def use_legacy_dev_fixture(browser):
    script = str(Path(__file__).with_name('legacy_dev_fixture.js'))
    new_page = browser.new_page
    new_context = browser.new_context

    def page_with_fixture(*args, **kwargs):
        page = new_page(*args, **kwargs)
        page.set_default_navigation_timeout(120000)
        page.add_init_script(path=script)
        return page

    def context_with_fixture(*args, **kwargs):
        context = new_context(*args, **kwargs)
        context.set_default_navigation_timeout(120000)
        context.add_init_script(path=script)
        return context

    browser.new_page = page_with_fixture
    browser.new_context = context_with_fixture
