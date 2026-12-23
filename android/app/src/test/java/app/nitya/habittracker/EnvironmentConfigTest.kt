package app.nitya.habittracker

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EnvironmentConfigTest {

    @Test
    fun buildConfigEnvNameIsValid() {
        val valid = setOf("QA", "UAT", "PROD")
        assertTrue(
            "Expected ENV_NAME in $valid but got ${BuildConfig.ENV_NAME}",
            BuildConfig.ENV_NAME in valid
        )
    }

    @Test
    fun apiBaseUrlUsesHttps() {
        assertTrue(
            "API_BASE_URL must use HTTPS: ${BuildConfig.API_BASE_URL}",
            BuildConfig.API_BASE_URL.startsWith("https://")
        )
    }

    @Test
    fun applicationIdMatchesEnvironmentIsolation() {
        val appId = BuildConfig.APPLICATION_ID
        when (BuildConfig.ENV_NAME) {
            "QA" -> assertTrue("QA must use .qa suffix: $appId", appId.endsWith(".qa"))
            "UAT" -> assertTrue("UAT must use .uat suffix: $appId", appId.endsWith(".uat"))
            "PROD" -> {
                assertFalse("PROD must not use .qa suffix", appId.endsWith(".qa"))
                assertFalse("PROD must not use .uat suffix", appId.endsWith(".uat"))
                assertEquals("app.nitya.habittracker", appId)
            }
        }
    }
}
